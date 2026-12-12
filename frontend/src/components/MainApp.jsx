import { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import './MainApp.css';
import Mailbox from './Mailbox';
import MailDialog from './MailDialog';
import TaskPanel from './TaskPanel';
import TodoSidebar from './TodoSidebar';
import MessageReader from './MessageReader';
import DraftAssist from './DraftAssist';
import Icon from './Icon';

const API_URL = '/api';

const getPersonLabel = (person) => {
  if (!person) return 'Unknown';
  if (typeof person === 'string') {
    return /^[a-f\d]{24}$/i.test(person) ? 'Unknown' : person;
  }
  return person.nickname || person.username || person.email || 'Unknown';
};

const dedupeMails = (mailList) => {
  const unique = new Map();
  mailList.filter(mail => mail?._id).forEach(mail => unique.set(mail._id, mail));
  return Array.from(unique.values()).sort(
    (first, second) => new Date(second.createdAt || 0) - new Date(first.createdAt || 0)
  );
};

function MainApp({ user, onLogout }) {
  const [currentView, setCurrentView] = useState('inbox');
  const [folders, setFolders] = useState({});
  const [assistantSearch, setAssistantSearch] = useState(null);
  const mails = (currentView === 'inbox' && assistantSearch) || folders[currentView] || [];
  const [selectedMail, setSelectedMail] = useState(null);
  const [showCompose, setShowCompose] = useState(false);
  const [composeForm, setComposeForm] = useState({ to: '', subject: '', body: '' });
  const [composeAttachments, setComposeAttachments] = useState([]);
  const [isSending, setIsSending] = useState(false);
  const [uploadStatus, setUploadStatus] = useState('');
  const [isImprovingDraft, setIsImprovingDraft] = useState(false);
  const [showCaffeena, setShowCaffeena] = useState(false);
  const [caffeenaMessages, setCaffeenaMessages] = useState([]);
  const [caffeenaInput, setCaffeenaInput] = useState('');
  const [voiceModeEnabled, setVoiceModeEnabled] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const messagesEndRef = useRef(null);
  const recognitionRef = useRef(null);
  const lastSpokenMessageIndexRef = useRef(-1);
  const fileInputRef = useRef(null);
  const [inboxCount, setInboxCount] = useState(0);
  const [aiAnalysis, setAiAnalysis] = useState(null);
  const [aiReply, setAiReply] = useState(null);
  const [aiTasks, setAiTasks] = useState(null);
  const [showAiPanel, setShowAiPanel] = useState(false);
  const [tasks, setTasks] = useState([]);
  const [showTaskPanel, setShowTaskPanel] = useState(false);
  const [tasksLoading, setTasksLoading] = useState(true);
  const [tasksError, setTasksError] = useState(false);
  const [profileUser, setProfileUser] = useState(user);
  const [showProfile, setShowProfile] = useState(false);
  const [isSavingAvatar, setIsSavingAvatar] = useState(false);
  const profileFileInputRef = useRef(null);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [newMailNotice, setNewMailNotice] = useState(null);
  const initialInboxLoadedRef = useRef(false);
  const knownMailIdsRef = useRef(new Set());
  const [notice, setNotice] = useState('');
  const [refreshingFolder, setRefreshingFolder] = useState(null);
  const [mailError, setMailError] = useState('');
  const mailLoading = (!folders[currentView] && !mailError) || refreshingFolder === currentView;
  const folderRef = useRef(currentView);
  const requestNumber = useRef({ inbox: 0, sent: 0 });
  const quietRequests = useRef(new Set());


  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 7000);
    return () => clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (!newMailNotice) return;
    const timer = setTimeout(() => setNewMailNotice(null), 10000);
    return () => clearTimeout(timer);
  }, [newMailNotice]);

  async function fetchFolder(folder, quiet = false) {
    if (quiet && quietRequests.current.has(folder)) return;
    const request = ++requestNumber.current[folder];
    const current = () => request === requestNumber.current[folder];
    if (quiet) quietRequests.current.add(folder);
    else if (folder === folderRef.current) { setRefreshingFolder(folder); setMailError(''); }
    try {
      const { data } = await axios.get(API_URL + '/mail/' + folder);
      if (!current()) return;
      const list = dedupeMails(data.mails);
      if (folder === 'inbox') {
        setInboxCount(list.filter(mail => !mail.isRead).length);
        const incoming = list.filter(mail => !mail.isRead && !knownMailIdsRef.current.has(mail._id));
        if (initialInboxLoadedRef.current && incoming.length) {
          setNewMailNotice({ mail: incoming[0], count: incoming.length });
          playMailNotification();
        }
        initialInboxLoadedRef.current = true;
        knownMailIdsRef.current = new Set(list.map(mail => mail._id));
      }
      setFolders(previous => ({ ...previous, [folder]: list }));
      if (folder === folderRef.current) setMailError('');
    } catch {
      if (!quiet && current() && folder === folderRef.current) {
        setMailError('Your mailbox could not refresh. Check your connection and try again.');
      }
    } finally {
      if (quiet) quietRequests.current.delete(folder);
      if (current()) setRefreshingFolder(active => active === folder ? null : active);
    }
  }

  useEffect(() => {
    folderRef.current = currentView;
    setMailError('');
    if (currentView !== 'dashboard') fetchFolder(currentView);
  }, [currentView]);

  useEffect(() => {
    function refreshInbox() {
      if (!document.hidden) fetchFolder('inbox', true);
    }
    const inboxTimer = setInterval(refreshInbox, 5000);
    const sentTimer = setInterval(() => {
      if (!document.hidden && folderRef.current === 'sent') fetchFolder('sent', true);
    }, 15000);
    document.addEventListener('visibilitychange', refreshInbox);
    return () => {
      clearInterval(inboxTimer);
      clearInterval(sentTimer);
      document.removeEventListener('visibilitychange', refreshInbox);
    };
  }, []);

  useEffect(() => { loadTasks(); }, []);

  function playMailNotification() {
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      const context = new AudioContext();
      if (context.state !== 'running') { void context.close(); return; }
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.frequency.value = 880;
      gain.gain.setValueAtTime(0.0001, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.12, context.currentTime + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.2);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start();
      oscillator.stop(context.currentTime + 0.2);
      oscillator.addEventListener('ended', () => context.close());
    } catch (error) {
      console.warn('Mail notification sound unavailable:', error);
    }
  };

  const stopVoiceListening = () => {
    const recognition = recognitionRef.current;
    if (recognition) {
      recognition.onresult = null;
      recognition.onerror = null;
      recognition.onend = null;
      recognition.stop();
      recognitionRef.current = null;
    }
    setIsListening(false);
  };

  const speakText = (text) => {
    if (!window.speechSynthesis || !text?.trim()) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1;
    utterance.pitch = 1;
    utterance.lang = 'en-US';
    window.speechSynthesis.speak(utterance);
  };

  const startVoiceListening = () => {
    if (!voiceModeEnabled) {
      setNotice('Turn on Assistant voice chat first.');
      return;
    }
    if (isListening) {
      stopVoiceListening();
      return;
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setNotice('Voice input is not supported in this browser.');
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = 'en-US';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      const transcript = Array.from(event.results)
        .map(result => result[0]?.transcript || '')
        .join(' ')
        .trim();
      if (transcript) {
        setCaffeenaInput(transcript);
        chatWithCaffeena(transcript);
      }
    };

    recognition.onerror = (event) => {
      console.error('Voice input error:', event.error);
      setIsListening(false);
      recognitionRef.current = null;
    };

    recognition.onend = () => {
      setIsListening(false);
      recognitionRef.current = null;
    };

    recognitionRef.current = recognition;
    setIsListening(true);
    try { recognition.start(); } catch {
      setIsListening(false); recognitionRef.current = null; setNotice('Microphone unavailable. Check your browser permissions.');
    }
  };

  const handleVoiceToggle = () => {
    setVoiceModeEnabled(current => {
      if (!current) {
        lastSpokenMessageIndexRef.current = caffeenaMessages.length - 1;
      } else {
        stopVoiceListening();
      }
      return !current;
    });
  };

  const openProfile = async () => {
    setShowProfile(true);
    try {
      const response = await axios.get(`${API_URL}/auth/profile`);
      setProfileUser(response.data.user);
    } catch (error) {
      console.error('Failed to load profile:', error);
    }
  };

  const changeAvatar = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type) ||
        file.size > 10 * 1024 * 1024) {
      setNotice('Choose a JPG, PNG, WEBP, or GIF image up to 10 MB.');
      event.target.value = '';
      return;
    }
    setIsSavingAvatar(true);
    try {
      const saved = await axios.post(`${API_URL}/auth/profile/avatar/upload`, file, {
        headers: {
          'Content-Type': file.type
        },
        maxBodyLength: 10 * 1024 * 1024,
        maxContentLength: 10 * 1024 * 1024
      });
      setProfileUser(saved.data.user);

    } catch (error) {
      const detail = error.response?.data?.message || error.message;
      setNotice('Could not update picture: ' + detail);
    } finally {
      setIsSavingAvatar(false);
      event.target.value = '';
    }
  };

  const saveProfile = async (event) => {
    event.preventDefault();
    setIsSavingProfile(true);
    try {
      const response = await axios.put(`${API_URL}/auth/profile`, {
        nickname: profileUser.nickname || '',
        companyName: profileUser.companyName || '',
        bio: profileUser.bio || ''
      });
      setProfileUser(response.data.user);

      setNotice('Profile updated successfully.');
    } catch (error) {
      setNotice(`Failed to update profile: ${error.response?.data?.message || error.message}`);
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleProfileDrop = (event) => {
    event.preventDefault();
    const file = event.dataTransfer.files?.[0];
    if (file) changeAvatar({ target: { files: [file], value: '' } });
  };

  // Auto-scroll to bottom of chat when new messages arrive
  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [caffeenaMessages]);

  useEffect(() => {
    if (!voiceModeEnabled) {
      stopVoiceListening();
      window.speechSynthesis?.cancel();
      return;
    }

    const lastIndex = caffeenaMessages.length - 1;
    const lastMessage = caffeenaMessages[lastIndex];
    if (
      lastMessage &&
      lastMessage.role === 'assistant' &&
      lastSpokenMessageIndexRef.current !== lastIndex
    ) {
      lastSpokenMessageIndexRef.current = lastIndex;
      speakText(lastMessage.content);
    }
  }, [caffeenaMessages, voiceModeEnabled]);

  useEffect(() => () => {
    stopVoiceListening();
    window.speechSynthesis?.cancel();
  }, []);

  async function loadTasks() {
    try {
      const response = await axios.get(`${API_URL}/tasks`);
      setTasks(response.data.tasks);
      setTasksError(false);
    } catch (error) {
      setTasksError(true);
      console.error('Error loading tasks:', error);
    } finally {
      setTasksLoading(false);
    }
  };

  const loadInbox = () => fetchFolder('inbox');

  const searchInboxWithCaffeena = async (message) => {
    const fromMatch = message.match(/\b(?:from|by)\s+(.+?)(?=\s+(?:about|regarding|with|containing|that|which)\b|$)/i);
    const emailMatch = message.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
    const queryMatch = message.match(/\b(?:about|regarding|containing|with the word|for)\s+["']?(.+?)["']?$/i);
    const params = new URLSearchParams();
    const from = emailMatch?.[0] || fromMatch?.[1]?.trim();
    const query = queryMatch?.[1]?.trim();
    const unread = /\bunread|new\b/i.test(message);
    const read = /\bread\b/i.test(message) && !unread;

    if (from) params.set('from', from);
    if (query && !/^mail|emails?$/i.test(query)) params.set('q', query);
    if (unread) params.set('unread', 'true');
    if (read) params.set('read', 'true');

    try {
      const response = await axios.get(`${API_URL}/mail/search?${params.toString()}`);
      setAssistantSearch(dedupeMails(response.data.mails));
      setCurrentView('inbox');
      setSelectedMail(null);
      setShowCompose(false);
      const filters = [
        from && `from ${from}`,
        query && `about "${query}"`,
        unread && 'unread',
        read && 'read'
      ].filter(Boolean);
      setCaffeenaMessages(prev => [...prev, {
        role: 'assistant',
        content: response.data.mails.length
          ? `I found ${response.data.mails.length} email${response.data.mails.length === 1 ? '' : 's'}${filters.length ? ` ${filters.join(', ')}` : ''}.`
          : `I couldn't find any emails${filters.length ? ` ${filters.join(', ')}` : ''}.`,
        suggestions: ['Show my inbox', 'Find unread emails', 'Find emails about today']
      }]);
    } catch (error) {
      console.error('Error searching inbox with Assistant:', error);
      setCaffeenaMessages(prev => [...prev, {
        role: 'assistant',
        content: 'I could not search your inbox right now. Please try again.',
        suggestions: ['Show my inbox', 'Find unread emails']
      }]);
    }
  };

  const loadSent = () => fetchFolder('sent');

  async function uploadAttachment(file) {
    const base = API_URL + '/mail/attachments';
    if (file.size > 8 * 1024 ** 2 && user.attachmentStorage !== 's3') {
      const { data: { attachment } } = await axios.post(base + '/chunked', {
        name: file.name.slice(0, 255), size: file.size
      });
      const partCount = Math.ceil(file.size / attachment.chunkSize);
      let next = 0;
      let uploadedBytes = 0;
      let failure;
      setUploadStatus('Uploading ' + file.name + ' · 0%');
      async function uploadParts() {
        while (!failure && next < partCount) {
          const index = next++;
          const offset = index * attachment.chunkSize;
          const chunk = file.slice(offset, offset + attachment.chunkSize, 'application/octet-stream');
          const put = () => axios.put(base + '/chunked/' + attachment.id + '/' + index, chunk, {
            headers: { 'Content-Type': 'application/octet-stream' }, timeout: 120000
          });
          try {
            try { await put(); } catch (error) {
              if (error.response && error.response.status < 500) throw error;
              await put();
            }
            uploadedBytes += chunk.size;
            setUploadStatus('Uploading ' + file.name + ' · ' + Math.floor(100 * uploadedBytes / file.size) + '%');
          } catch (error) {
            failure = error;
          }
        }
      }
      await Promise.all(Array.from({ length: Math.min(3, partCount) }, uploadParts));
      if (failure) throw failure;
      return attachment;
    }
    setUploadStatus('Uploading ' + file.name + '…');
  if (file.size <= 25 * 1024 * 1024) {
    const response = await axios.post(`${API_URL}/mail/attachments/upload`, file, {
      headers: {
        'Content-Type': file.type || 'application/octet-stream',
        'X-File-Name': encodeURIComponent(file.name)
      },
      maxBodyLength: 25 * 1024 * 1024,
      maxContentLength: 25 * 1024 * 1024
    });
    return response.data.attachment;
  }

  const initiateResponse = await axios.post(`${API_URL}/mail/attachments/multipart/initiate`, {
    files: [{
      name: file.name,
      type: file.type || 'application/octet-stream',
      size: file.size
    }]
  });
  const attachment = initiateResponse.data.attachments[0];
  try {
    const parts = [];
    for (let start = 0, partNumber = 1; start < file.size; start += attachment.partSize, partNumber += 1) {
      parts.push({ partNumber, blob: file.slice(start, Math.min(start + attachment.partSize, file.size)) });
    }
    const uploadedParts = [];

    for (let start = 0; start < parts.length; start += 100) {
      const batch = parts.slice(start, start + 100);
      const presignResponse = await axios.post(`${API_URL}/mail/attachments/multipart/presign`, {
        key: attachment.key,
        uploadId: attachment.uploadId,
        partNumbers: batch.map(part => part.partNumber)
      });

      const uploaded = await Promise.all(presignResponse.data.urls.map(async ({ partNumber, url }) => {
        let response;
        for (let attempt = 0; attempt < 3; attempt += 1) {
          response = await fetch(url, { method: 'PUT', body: batch.find(part => part.partNumber === partNumber).blob });
          if (response.ok) break;
        }
        const etag = response?.headers.get('ETag');
        if (!response?.ok || !etag) throw new Error(`Upload failed for ${file.name}, part ${partNumber}`);
        return { ETag: etag, PartNumber: partNumber };
      }));
      uploadedParts.push(...uploaded);
    }

    await axios.post(`${API_URL}/mail/attachments/multipart/complete`, {
      key: attachment.key,
      uploadId: attachment.uploadId,
      parts: uploadedParts.sort((a, b) => a.PartNumber - b.PartNumber)
    });
    return attachment;
  } catch (error) {
    await axios.delete(`${API_URL}/mail/attachments/multipart`, {
      data: { key: attachment.key, uploadId: attachment.uploadId }
    }).catch(() => {});
    throw error;
  }

  }

  const handleCompose = async (e) => {
    e.preventDefault();
    if (isSending) return;
    setIsSending(true);
    try {
      const attachments = [];
      for (const file of composeAttachments) attachments.push(await uploadAttachment(file));
      setUploadStatus('');

      await axios.post(`${API_URL}/mail/send`, {
        recipientEmail: composeForm.to,
        replyTo: composeForm.replyAddress?.toLowerCase() === composeForm.to.trim().toLowerCase() ? composeForm.replyTo : undefined,
        subject: composeForm.subject,
        body: composeForm.body,
        attachments
      });
      setNotice('Mail sent successfully!');
      setComposeForm({ to: '', subject: '', body: '' });
      setComposeAttachments([]);
      setShowCompose(false);
      if (!composeForm.replyTo || !selectedMail) {
        setSelectedMail(null);
        setCurrentView('sent');
        if (currentView === 'sent') await loadSent();
      }
    } catch (error) {
      console.error('Error sending mail:', error);
      setNotice(`Failed to send mail: ${error.response?.data?.message || error.message}`);
    } finally {
      setUploadStatus('');
      setIsSending(false);
    }
  };

  const improveComposeDraft = async () => {
    if (!composeForm.subject.trim() || !composeForm.body.trim()) {
      setNotice('Enter a subject and message before improving the draft.');
      return;
    }
    setIsImprovingDraft(true);
    try {
      const response = await axios.post(`${API_URL}/ai/improve-draft`, {
        subject: composeForm.subject,
        body: composeForm.body
      });
      setComposeForm(current => ({
        ...current,
        subject: response.data.draft.subject,
        body: response.data.draft.body
      }));
    } catch (error) {
      console.error('Error improving compose draft:', error);
      setNotice(`Failed to improve draft: ${error.response?.data?.message || error.message}`);
    } finally {
      setIsImprovingDraft(false);
    }
  };

  const handleAttachmentSelection = (event) => {
    const files = Array.from(event.target.files || []);
    if (files.length > 10) {
      setNotice('You can attach up to 10 files per mail.');
      event.target.value = '';
      return;
    }
    const fileLimit = 500 * 1024 * 1024;
    const oversized = files.find(file => !file.size || file.size > fileLimit);
    if (oversized) {
      setNotice(`Choose a non-empty file within the ${fileLimit / 1024 / 1024} MB limit.`);
      event.target.value = '';
      return;
    }
    const combined = [...composeAttachments, ...files];
    if (combined.length > 10) { setNotice('You can attach up to 10 files per message.'); return; }
    setComposeAttachments(combined);
    event.target.value = '';
  };

  const downloadAttachment = async (mailId, attachmentId) => {
    try {
      const response = await axios.get(
        `${API_URL}/mail/${mailId}/attachments/${attachmentId}`
      );
      const link = document.createElement('a');
      link.href = response.data.url;
      link.download = '';
      link.click();
    } catch (error) {
      setNotice(`Failed to download attachment: ${error.response?.data?.message || error.message}`);
    }
  };

  const deleteMail = async (mailId) => {
    if (!window.confirm('Delete this message for both sender and recipient?')) return;
    try {
      await axios.delete(API_URL + '/mail/' + mailId);
      setSelectedMail(null);
      await fetchFolder(currentView);
      setNotice('Message deleted.');
    } catch (error) { setNotice(error.response?.data?.message || 'Could not delete the message.'); }
  };

  const handleMailClick = async (mail) => {
    setAiAnalysis(null); setAiReply(null); setAiTasks(null);
    setSelectedMail(mail);
    if (!mail.isRead && currentView === 'inbox') {
      const readMail = { ...mail, isRead: true };
      const markRead = list => list.map(item => item._id === mail._id ? { ...item, isRead: true } : item);
      setFolders(previous => ({ ...previous, inbox: markRead(previous.inbox || []) }));
      setAssistantSearch(previous => previous && markRead(previous));
      setSelectedMail(readMail);
      try {
        await axios.put(`${API_URL}/mail/${mail._id}/read`, {});
        loadInbox();
      } catch (error) {
        console.error('Error marking as read:', error);
      }
    }

  };

  const handleDelete = message => deleteMail(message._id);

  const askCaffeena = async (action, mailContent = null) => {
    try {
      const response = await axios.post(`${API_URL}/ai/caffeena`,
        { action, mailContent }
      );
      setCaffeenaMessages(prev => [
        ...prev,
        { role: 'assistant', content: response.data.message, suggestions: response.data.suggestions }
      ]);
    } catch (error) {
      console.error('Error asking Assistant:', error);
    }
  };

  const draftEmailWithCaffeena = async (message) => {
    const recipientMatch = message.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
    const recipientEmail = recipientMatch?.[0] || '';

    try {
      const response = await axios.post(
        `${API_URL}/ai/write`,
        { task: message }
      );
      const email = response.data.email || {};
      const to = email.recipient || recipientEmail;

      if (!email.subject || !email.body) {
        throw new Error('The email draft was incomplete');
      }

      setComposeForm({
        to,
        subject: email.subject,
        body: email.body
      });
      setComposeAttachments([]);
      setShowCaffeena(false);
      setShowCompose(true);
    } catch (error) {
      console.error('Error drafting email with Assistant:', error);
      setCaffeenaMessages(prev => [...prev, {
        role: 'assistant',
        content: 'I could not create a complete draft. Please include the recipient and what you want the email to say, then try again.',
        suggestions: ['Draft a generic task regeneration request', 'Compose email']
      }]);
    }
  };

  const chatWithCaffeena = async (message) => {
    if (!message.trim()) return;

    setCaffeenaMessages(prev => [...prev, { role: 'user', content: message }]);
    setCaffeenaInput('');

    // Parse the user's intent
    const lowerMessage = message.toLowerCase();

    const requestsEmail = (
      (lowerMessage.includes('send') || lowerMessage.includes('draft') || lowerMessage.includes('compose')) &&
      (lowerMessage.includes('mail') || lowerMessage.includes('email')) &&
      /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(message)
    );
    const searchesInbox = (
      (lowerMessage.includes('find') || lowerMessage.includes('search') || lowerMessage.includes('look for')) &&
      (lowerMessage.includes('mail') || lowerMessage.includes('email') || lowerMessage.includes('inbox'))
    );
    const asksAboutMail = (
      (lowerMessage.includes('mail') || lowerMessage.includes('email')) &&
      (
        lowerMessage.includes('read') ||
        lowerMessage.includes('unread') ||
        lowerMessage.includes('from ') ||
        lowerMessage.includes('by ') ||
        lowerMessage.includes('is there') ||
        lowerMessage.includes('do i have')
      )
    );

    if (requestsEmail) {
      await draftEmailWithCaffeena(message);
    } else if (searchesInbox || asksAboutMail) {
      await searchInboxWithCaffeena(message);
    } else if (
      (lowerMessage.includes('inbox') && (
        lowerMessage.includes('show') ||
        lowerMessage.includes('open') ||
        lowerMessage.includes('check') ||
        lowerMessage.includes('go')
      )) ||
      lowerMessage.trim() === 'inbox'
    ) {
      setCurrentView('inbox');
      setSelectedMail(null);
      setShowCompose(false);
      setShowCaffeena(false);
      await loadInbox();
      setCaffeenaMessages(prev => [...prev, {
        role: 'assistant',
        content: 'Your inbox is open and refreshed.',
        suggestions: ['Summarize all emails', 'Check for spam', 'Show my tasks']
      }]);
    } else if (lowerMessage.includes('show') && lowerMessage.includes('task')) {
      setShowTaskPanel(true);
      setShowCaffeena(false);
      setCaffeenaMessages(prev => [...prev, {
        role: 'assistant',
        content: 'I\'ve opened your task panel. You can view and manage your tasks there.',
        suggestions: ['Close task panel', 'Show inbox', 'Compose email']
      }]);
    } else if (lowerMessage.includes('close') && lowerMessage.includes('task')) {
      setShowTaskPanel(false);
      setCaffeenaMessages(prev => [...prev, {
        role: 'assistant',
        content: 'I\'ve closed the task panel.',
        suggestions: ['Show my tasks', 'Show inbox', 'Ask Assistant']
      }]);
    } else if (lowerMessage.includes('spam') || lowerMessage.includes('summarize all')) {
      setCaffeenaMessages(prev => [...prev, {
        role: 'assistant', content: 'Open a message to analyze its content or extract its tasks.',
        suggestions: ['Show inbox', 'Show my tasks']
      }]);
    } else if (lowerMessage.includes('compose') || lowerMessage.includes('write')) {
      setShowCompose(true);
      setShowCaffeena(false);
      setCaffeenaMessages(prev => [...prev, {
        role: 'assistant',
        content: 'I\'ve opened the compose window for you. Need help writing the email?',
        suggestions: ['Help me write an email', 'Show inbox', 'Cancel']
      }]);
    } else if (lowerMessage.includes('help') || lowerMessage.includes('what can you do')) {
      setCaffeenaMessages(prev => [...prev, {
        role: 'assistant',
        content: 'I\'m Assistant, your intelligent email assistant! I can help you with:\n\n• Summarize emails and extract key information\n• Extract tasks and deadlines from emails\n• Generate professional or casual replies\n• Manage your task list\n• Check for spam\n• Navigate your inbox\n\nJust tell me what you need!',
        suggestions: ['Summarize current email', 'Extract tasks', 'Generate reply', 'Show my tasks']
      }]);
    } else if (lowerMessage.includes('summarize') && selectedMail) {
      const analysis = await summarizeEmail();
      if (!analysis) return;
      setCaffeenaMessages(prev => [...prev, {
        role: 'assistant',
        content: 'I\'ve analyzed this email. Here\'s the summary:',
        analysis,
        suggestions: ['Extract tasks', 'Generate reply', 'Show my tasks']
      }]);
    } else if (lowerMessage.includes('task') && selectedMail) {
      const extractedTasks = await extractTasks();
      setCaffeenaMessages(prev => [...prev, {
        role: 'assistant',
        content: `I found ${extractedTasks?.tasks?.length || 0} tasks in this email and added them to your task list.`,
        tasks: extractedTasks,
        suggestions: ['Show my tasks', 'Generate reply', 'Summarize email']
      }]);
    } else if (lowerMessage.includes('reply') && selectedMail) {
      const replyType = lowerMessage.includes('casual') ? 'casual' : 'professional';
      const reply = await generateReply(replyType);
      if (!reply) return;
      setCaffeenaMessages(prev => [...prev, {
        role: 'assistant',
        content: 'Here\'s a suggested reply:',
        reply,
        suggestions: ['Use this reply', 'Extract tasks', 'Show my tasks']
      }]);
    } else {
      // Use Groq API for intelligent responses
      try {
        const response = await axios.post(`${API_URL}/ai/chat`,
          { message }
        );
        setCaffeenaMessages(prev => [...prev, {
          role: 'assistant',
          content: response.data.message,
          suggestions: response.data.suggestions || ['Show my tasks', 'Show inbox', 'Help']
        }]);
      } catch (error) {
        setCaffeenaMessages(prev => [...prev, {
          role: 'assistant',
          content: 'I can help you with emails, tasks, and more. Try asking me to summarize an email, extract tasks, or generate a reply!',
          suggestions: ['Summarize current email', 'Extract tasks', 'Generate reply', 'Show my tasks']
        }]);
      }
    }
  };

  const summarizeEmail = async (message = selectedMail) => {
    if (!message) return;
    try {
      const response = await axios.post(`${API_URL}/ai/summarize`,
        {
          sender: getPersonLabel(message.sender),
          subject: message.subject,
          body: message.body
        }
      );
      setAiAnalysis(response.data.analysis);
      setAiReply(null); setAiTasks(null); setShowCaffeena(false);
      setShowAiPanel(true);
      return response.data.analysis;
    } catch (error) {
      console.error('Error summarizing email:', error);
      setNotice(error.response?.data?.message || 'Failed to summarize email');
    }
  };

  const readSummaryAloud = () => {
    if (!aiAnalysis?.summary) {
      setNotice('Summarize the email first, then I can read the summary aloud.');
      return;
    }
    speakText(aiAnalysis.summary);
  };

  const generateReply = async (replyType = 'professional', message = selectedMail) => {
    if (!message) return;
    try {
      const response = await axios.post(`${API_URL}/ai/reply`,
        {
          sender: getPersonLabel(message.sender),
          subject: message.subject,
          body: message.body,
          replyType
        }
      );
      setAiReply({ ...response.data.reply, source: message });
      setAiAnalysis(null); setAiTasks(null); setShowCaffeena(false);
      setShowAiPanel(true);
      return response.data.reply;
    } catch (error) {
      console.error('Error generating reply:', error);
      setNotice(error.response?.data?.message || 'Failed to generate reply');
    }
  };

  const extractTasks = async (message = selectedMail) => {
    if (!message) return;
    try {
      const response = await axios.post(`${API_URL}/ai/tasks`,
        {
          sender: getPersonLabel(message.sender),
          subject: message.subject,
          body: message.body,
          mailId: message._id
        }
      );
      const extractedTasks = { tasks: response.data.tasks || [] };
      setAiTasks(extractedTasks);
      setAiAnalysis(null); setAiReply(null); setShowCaffeena(false);
      setShowAiPanel(true);
      // Refresh tasks after extraction
      await loadTasks();
      return extractedTasks;
    } catch (error) {
      console.error('Error extracting tasks:', error);
      setNotice(error.response?.data?.message || 'Failed to extract tasks');
      return null;
    }
  };

  function replyRecipient(message) {
    if (String(message.sender?._id) === String(user.id)) return message.recipient?.email || '';
    return message.sender?.email || '';
  }

  const applyAiReply = () => {
    if (!aiReply || !selectedMail) return;
    const source = aiReply.source || selectedMail;
    const address = replyRecipient(source);
    if ((composeForm.to || composeForm.subject || composeForm.body || composeAttachments.length) && !window.confirm('Replace your current draft with this reply?')) return;
    setComposeAttachments([]);
    setComposeForm({
      replyTo: source._id,
      replyAddress: address,
      to: address,
      subject: aiReply.subject,
      body: aiReply.body
    });
    setShowAiPanel(false);
    setShowCompose(true);
  };

  const handleCaffeenaSuggestion = (suggestion) => {
    const lower = suggestion.toLowerCase();
    if (lower.includes('use this reply') && aiReply) {
      applyAiReply();
    } else {
      chatWithCaffeena(suggestion);
    }
  };

  return (
    <div className="main-app">
      <Mailbox user={profileUser} folder={currentView} mails={mails}
        unreadCount={inboxCount} taskCount={tasks.length} hasDraft={Boolean(composeForm.to || composeForm.subject || composeForm.body || composeAttachments.length)}
        composing={showCompose} reading={Boolean(selectedMail)} loading={mailLoading} error={mailError} personLabel={getPersonLabel}
        onNavigate={folder => {
          setAssistantSearch(null);
          setSelectedMail(null); setShowCompose(false); setCurrentView(folder);
          if (folder === currentView && folder !== 'dashboard') fetchFolder(folder);
        }}
        onCompose={() => setShowCompose(true)} onRead={mail => {
          setAiAnalysis(null); setAiTasks(null); setAiReply(null); handleMailClick(mail);
        }} onTasks={() => setShowTaskPanel(true)}
        todoSidebar={<TodoSidebar tasks={tasks} loading={tasksLoading} error={tasksError}
          onReload={loadTasks} onAdd={() => setShowTaskPanel('new')}
          onEdit={setShowTaskPanel} onManage={() => setShowTaskPanel(true)} />}
        onAssistant={() => { setShowCaffeena(true); if (!caffeenaMessages.length) askCaffeena('check_new_mail'); }}
        onProfile={openProfile} onLogout={onLogout} onRefresh={currentView === 'inbox' ? loadInbox : loadSent}>
        {showCompose ? <section className="compose-page">
          <div className="compose-heading"><h1>New message</h1><button className="quiet-icon" title="Close composer" aria-label="Close composer" disabled={isSending} onClick={() => setShowCompose(false)}><Icon name="close" /></button></div>
          <form className="compose-sheet" onSubmit={handleCompose}>
            <label className="compose-line"><span>To</span><input type="email" value={composeForm.to} onChange={e => setComposeForm({...composeForm, to:e.target.value})} autoComplete="off" required placeholder="Recipient’s Mail address" /></label>
            <label className="compose-line"><span>Subject</span><input value={composeForm.subject} onChange={e => setComposeForm({...composeForm, subject:e.target.value})} required placeholder="Add a subject" /></label>
            <textarea className="compose-message" aria-label="Message body" value={composeForm.body} onChange={e => setComposeForm({...composeForm, body:e.target.value})} required placeholder="Write your message…" />
            {composeAttachments.length > 0 && <div className="selected-files">{composeAttachments.map((file, index) =>
              <span className="file-chip" key={`${file.name}-${index}`}><Icon name="attachment" size={14}/><span>{file.name}</span><button type="button" className="quiet-icon" disabled={isSending} aria-label={`Remove ${file.name}`} onClick={() => setComposeAttachments(current => current.filter((_, i) => i !== index))}><Icon name="close" size={14}/></button></span>)}</div>}
            <input type="file" multiple hidden ref={fileInputRef} onChange={handleAttachmentSelection}/>
            <DraftAssist disabled={isSending || isImprovingDraft} hasMessage={Boolean(composeForm.subject || composeForm.body)} onUse={email => setComposeForm(current => ({ ...current, to: email.recipient || current.to, subject: email.subject, body: email.body }))} />
            {uploadStatus && <p className="mail-progress" role="status">{uploadStatus}</p>}
            <footer className="compose-footer">
              <button type="submit" className="mail-button primary" disabled={isSending || isImprovingDraft}><Icon name="send" size={17}/>{isSending ? 'Sending…' : 'Send'}</button>
              <button type="button" className="mail-button plain" disabled={isSending} onClick={() => fileInputRef.current?.click()}><Icon name="attachment" size={17}/>Attach files</button>
              <button type="button" className="mail-button plain" disabled={isImprovingDraft || isSending || !composeForm.subject.trim() || !composeForm.body.trim()} onClick={improveComposeDraft}><Icon name="edit" size={16}/>{isImprovingDraft ? 'Editing…' : 'Improve wording'}</button>
            </footer>
          </form>
        </section> : selectedMail && <MessageReader key={selectedMail._id} mail={selectedMail} sent={currentView === 'sent'}
          personLabel={getPersonLabel} onBack={() => setSelectedMail(null)} onDelete={handleDelete} onSummary={summarizeEmail}
          onExtract={extractTasks} onGenerate={message => generateReply('professional', message)} onDownload={downloadAttachment}
          onReply={message => {
            if ((composeForm.subject || composeForm.body || composeForm.to || composeAttachments.length) && !window.confirm('Replace your current draft with a reply?')) return;
            const address = replyRecipient(message);
            setComposeForm({ replyTo: message._id, replyAddress: address, to: address,
              subject: /^re:/i.test(message.subject) ? message.subject : 'Re: ' + message.subject, body: '' });
            setComposeAttachments([]); setShowCompose(true);
          }} />}
      </Mailbox>

      {showCaffeena && <MailDialog title="Assistant" onClose={() => { setShowCaffeena(false); stopVoiceListening(); }} wide
        extra={<button className="mail-button plain" aria-pressed={voiceModeEnabled} onClick={handleVoiceToggle}><Icon name="volume" size={16}/>{voiceModeEnabled ? 'Voice on' : 'Voice off'}</button>}>
        <div className="chat-history" role="log" aria-label="Conversation">
          {!caffeenaMessages.length && <p className="chat-bubble">Ask about your inbox, draft a message, or find tasks.</p>}
          {caffeenaMessages.map((msg,i) => <div className={`chat-bubble ${msg.role}`} key={i}>
            <strong>{msg.role === 'assistant' ? 'Assistant' : 'You'}</strong><p>{msg.content}</p>
            {msg.analysis && <p>{msg.analysis.summary}</p>}
            {msg.tasks?.tasks?.length > 0 && <ul>{msg.tasks.tasks.map((task,j) => <li key={j}>{task.description}</li>)}</ul>}
            {msg.reply && <div><p>{msg.reply.subject}</p><p>{msg.reply.body}</p><button className="mail-button secondary" onClick={() => { applyAiReply(); setShowCaffeena(false); }}>Use reply</button></div>}
            {msg.suggestions?.length > 0 && <div className="suggestions">{msg.suggestions.map((s,j) => <button key={j} onClick={() => handleCaffeenaSuggestion(s)}>{s}</button>)}</div>}
          </div>)}<div ref={messagesEndRef}/>
        </div>
        <form className="chat-editor" onSubmit={e => { e.preventDefault(); chatWithCaffeena(caffeenaInput); }}>
          <input aria-label="Message Assistant" value={caffeenaInput} onChange={e => setCaffeenaInput(e.target.value)} placeholder="Message Assistant…" />
          <button type="button" className="quiet-icon" onClick={startVoiceListening} disabled={!voiceModeEnabled} aria-label={isListening ? 'Stop listening' : 'Dictate message'} title={isListening ? 'Stop listening' : 'Dictate message'}><Icon name="mic" /></button>
          <button className="mail-button primary" disabled={!caffeenaInput.trim()}>Send</button>
        </form>
      </MailDialog>}

      {showAiPanel && <MailDialog title="Message assistance" onClose={() => setShowAiPanel(false)} wide>
        {aiAnalysis && <section className="assistance-result"><h3>Summary</h3><p>{aiAnalysis.summary}</p>
          <button className="mail-button secondary" onClick={readSummaryAloud}><Icon name="volume" size={16}/>Read aloud</button>
          {aiAnalysis.action_items?.length > 0 && <><h3>Action items</h3><ul>{aiAnalysis.action_items.map((item,i) => <li key={i}>{item}</li>)}</ul></>}
          <dl>{[['Technologies',aiAnalysis.tech_stack?.join(', ')],['Deadline',aiAnalysis.deadline],['Priority',aiAnalysis.priority],['Reply needed',aiAnalysis.reply_required ? 'Yes' : 'No']].filter(([,value]) => value).map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        </section>}
        {aiReply && <section className="assistance-result"><h3>Suggested reply</h3><strong>{aiReply.subject}</strong><p>{aiReply.body}</p>
          <button className="mail-button primary" onClick={() => { applyAiReply(); setShowCaffeena(false); }}>Use this reply</button></section>}
        {aiTasks && <section className="assistance-result"><h3>Extracted tasks</h3>{aiTasks.tasks?.length ? <ul>
          {aiTasks.tasks.map((task,i) => <li key={i}><strong>{task.description}</strong><p>{[task.priority,task.due_date,task.assigned_to].filter(Boolean).join(' · ')}</p></li>)}</ul> : <p>No tasks were found in this message.</p>}</section>}
      </MailDialog>}

      {showTaskPanel && <TaskPanel
        startNew={showTaskPanel === 'new'}
        initialTask={typeof showTaskPanel === 'object' ? showTaskPanel : null}
        onClose={() => setShowTaskPanel(false)} onChange={loadTasks} />}

      {showProfile && <MailDialog title="Account settings" onClose={() => setShowProfile(false)}>
        <div className="profile-identity">
          {profileUser?.avatarUrl ? <img className="person-mark" src={profileUser.avatarUrl} alt=""/> : <span className="person-mark">{profileUser?.username?.[0]?.toUpperCase()}</span>}
          <div><strong>{profileUser?.username}</strong><span>{profileUser?.email}</span></div>
        </div>
        <input ref={profileFileInputRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={changeAvatar} hidden/>
        <button className="mail-button secondary avatar-choice" onClick={() => profileFileInputRef.current?.click()} disabled={isSavingAvatar} onDragOver={event => event.preventDefault()} onDrop={handleProfileDrop}><Icon name="user" size={16}/>{isSavingAvatar ? 'Uploading…' : 'Change profile photo'}</button>
        <form onSubmit={saveProfile} className="workspace-form">
          <label>Display name<input value={profileUser?.nickname || ''} maxLength={80} onChange={e => setProfileUser({...profileUser, nickname:e.target.value})}/></label>
          <label>Company<input value={profileUser?.companyName || ''} maxLength={120} onChange={e => setProfileUser({...profileUser, companyName:e.target.value})}/></label>
          <label>About<textarea rows={3} value={profileUser?.bio || ''} maxLength={500} onChange={e => setProfileUser({...profileUser, bio:e.target.value})}/></label>
          {notice && <p role="status">{notice}</p>}
          <div className="dialog-actions"><button className="mail-button primary" disabled={isSavingProfile || isSavingAvatar}>{isSavingProfile ? 'Saving…' : 'Save changes'}</button></div>
        </form>
      </MailDialog>}

      {notice && !showProfile && <div className="toast" role="status"><span>{notice}</span><button onClick={() => setNotice('')} aria-label="Dismiss notification">×</button></div>}
      {newMailNotice && <div className="incoming-notice">
        <button className="incoming-open" aria-label="Open inbox for new mail" onClick={() => {
          setNewMailNotice(null);
          setAssistantSearch(null);
          setShowCompose(false);
          setCurrentView('inbox');
          setSelectedMail(null);
        }}>
          <Icon name="mail" size={19} />
          <span role="status"><strong>{newMailNotice.count === 1 ? `New mail from ${getPersonLabel(newMailNotice.mail.sender)}` : `${newMailNotice.count} new messages`}</strong><small>{newMailNotice.mail.subject}</small></span>
        </button>
        <button className="incoming-dismiss" aria-label="Dismiss new mail notification" onClick={() => setNewMailNotice(null)}><Icon name="close" size={17} /></button>
      </div>}
    </div>
  );
}

export default MainApp;
