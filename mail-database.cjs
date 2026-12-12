const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { MongoClient, BSON } = require('./backend/node_modules/mongoose').mongo;
const { createGzip, createGunzip } = require('node:zlib');
const { Readable } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { createReadStream, createWriteStream } = require('node:fs');
const readline = require('node:readline');

const runtime = path.join(__dirname, '.runtime');
const authFile = path.join(runtime, 'database-auth.json');
const envFile = path.join(__dirname, 'backend', '.env');
const mongoBase = '127.0.0.1:27028';
const dbName = 'hawkmail';
const options = { serverSelectionTimeoutMS: 5000 };
const uri = (user, password, database) =>
  `mongodb://${user}:${password}@${mongoBase}/${database}?authSource=${database}`;

async function credentials(allowCreate) {
  try {
    return JSON.parse(await fs.readFile(authFile, 'utf8'));
  } catch (err) {
    if (err.code !== 'ENOENT' || !allowCreate) throw err;
    const secrets = {
      admin: crypto.randomBytes(40).toString('hex'),
      app: crypto.randomBytes(40).toString('hex')
    };
    try {
      await fs.writeFile(authFile, JSON.stringify(secrets), { flag: 'wx', mode: 0o600 });
      return secrets;
    } catch (writeError) {
      if (writeError.code === 'EEXIST') return credentials(false);
      throw writeError;
    }
  }
}

async function setup(secrets) {
  const adminClient = new MongoClient(uri('hawkMaintenance', secrets.admin, 'admin'), options);
  try {
    try {
      await adminClient.connect();
    } catch (err) {
      if (err.code !== 18) throw err;
      const bootstrap = new MongoClient(`mongodb://${mongoBase}/admin`, options);
      try {
        await bootstrap.db('admin').command({
          createUser: 'hawkMaintenance', pwd: secrets.admin, roles: ['root']
        });
      } finally {
        await bootstrap.close();
      }
      await adminClient.connect();
    }
    const db = adminClient.db(dbName);
    if (!(await db.command({ usersInfo: 'hawkApp' })).users.length) {
      await db.command({ createUser: 'hawkApp', pwd: secrets.app, roles: ['readWrite'] });
    }
    const url = uri('hawkApp', secrets.app, dbName);
    const appClient = new MongoClient(url, options);
    try {
      await appClient.db(dbName).listCollections().hasNext();
    } finally {
      await appClient.close();
    }
    let current = '';
    try { current = await fs.readFile(envFile, 'utf8'); } catch (err) {
      if (err.code !== 'ENOENT') throw err;
    }
    const next = /^MONGODB_URL=.*$/m.test(current)
      ? current.replace(/^MONGODB_URL=.*$/m, `MONGODB_URL=${url}`)
      : `${current.trimEnd()}\nMONGODB_URL=${url}\n`.trimStart();
    if (current !== next) {
      const temp = `${envFile}.${crypto.randomUUID()}.tmp`;
      await fs.writeFile(temp, next, { flag: 'wx', mode: 0o600 });
      await fs.rename(temp, envFile);
    }
    console.log('Local Hawk Mail database is ready on loopback port 27028.');
  } finally {
    await adminClient.close();
  }
}

async function* snapshot(db) {
  yield JSON.stringify({ format: 'hawk-mail-backup-v1', database: dbName }) + '\n';
  for (const collection of await db.listCollections({ type: 'collection' }).toArray()) {
    if (['sessions', 'emailchallenges'].includes(collection.name)) continue;
    const source = db.collection(collection.name);
    const indexes = (await source.indexes()).filter(index => index.name !== '_id_');
    yield BSON.EJSON.stringify({ collection: collection.name, indexes }, { relaxed: false }) + '\n';
    for await (const doc of source.find({}, { promoteValues: false })) {
      yield BSON.EJSON.stringify({ document: doc }, { relaxed: false }) + '\n';
    }
  }
}

async function backup(client, destination) {
  const backupDir = path.join(runtime, 'backups');
  await fs.mkdir(backupDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const finalPath = destination ? path.resolve(destination) : path.join(backupDir, `hawkmail-${stamp}.jsonl.gz`);
  const partial = `${finalPath}.${crypto.randomUUID()}.partial`;
  const admin = client.db('admin');
  let locked = false;
  async function unlock() {
    if (!locked) return;
    locked = false;
    await admin.command({ fsyncUnlock: 1 });
  }
  const interrupt = () => { unlock().finally(() => process.exit(130)); };
  try {
    await admin.command({ fsync: 1, lock: true });
    locked = true;
    process.once('SIGINT', interrupt);
    process.once('SIGTERM', interrupt);
    await pipeline(Readable.from(snapshot(client.db(dbName))), createGzip(), createWriteStream(partial, { flags: 'wx', mode: 0o600 }));
    // Hard-link publication is atomic and cannot overwrite an older backup.
    await fs.link(partial, finalPath);
  } finally {
    await unlock();
    process.removeListener('SIGINT', interrupt);
    process.removeListener('SIGTERM', interrupt);
    await fs.rm(partial, { force: true });
  }
  console.log('Backup saved:', finalPath);
}

async function restore(client, archive) {
  if (!archive) throw new Error('Provide the backup file path.');
  const name = `hawkmail_restore_${crypto.randomBytes(6).toString('hex')}`;
  const db = client.db(name);
  let source;
  let collections = 0;
  const input = createReadStream(archive);
  const unzip = createGunzip();
  const decompression = pipeline(input, unzip);
  // Stream failures are also reported by the line reader.
  decompression.catch(() => {});
  const lines = readline.createInterface({ input: unzip, crlfDelay: Infinity });
  let header = false;
  try {
    for await (const line of lines) {
      if (!header) {
        const info = JSON.parse(line);
        if (info.format !== 'hawk-mail-backup-v1' || info.database !== dbName) throw new Error('Unsupported archive.');
        header = true;
        continue;
      }
      const record = BSON.EJSON.parse(line, { relaxed: false });
      if (record.collection) {
        source = await db.createCollection(record.collection);
        if (record.indexes.length) await source.createIndexes(record.indexes);
        collections++;
      } else {
        if (!source || !record.document) throw new Error('Invalid collection record.');
        await source.insertOne(record.document);
      }
    }
    await decompression;
    if (!header) throw new Error('Empty archive.');
    console.log(`Restored ${collections} collections to a separate local database: ${name}`);
  } catch (err) {
    console.error('Incomplete restore database:', name);
    throw err;
  } finally {
    lines.close();
    input.destroy();
    unzip.destroy();
  }
}

async function main() {
  const [action, argument] = process.argv.slice(2);
  const secrets = await credentials(action === 'setup');
  if (action === 'setup') return setup(secrets);
  if (!['backup', 'restore'].includes(action)) throw new Error('Use setup, backup, or restore.');
  const client = new MongoClient(uri('hawkMaintenance', secrets.admin, 'admin'), options);
  try {
    if (action === 'backup') await backup(client, argument);
    else await restore(client, argument);
  } finally {
    await client.close();
  }
}

main().catch(err => {
  console.error('Database operation failed:', err.codeName || err.code || err.name);
  process.exitCode = 1;
});
