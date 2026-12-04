import React, { useState, useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import {
  Sparkles, X, Send, Bot, RefreshCw, ShoppingBag,
  Check, Info, Package, Camera, ShieldCheck, Lock, Tag,
  Maximize2, Minimize2, Copy, RotateCcw, Plus, History, Trash2
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';

const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // 4MB
const STORAGE_SESSIONS_KEY = 'niyanshu_chat_sessions_v1';
const STORAGE_ACTIVE_ID_KEY = 'niyanshu_active_session_v1';

function createSessionId() {
  return `niyanshu_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function renderInlineMarkdown(text) {
  if (!text) return null;
  const segments = text.split(/(\*\*.*?\*\*|`[^`]+`|\*[^*]+\*)/g);
  return segments.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={idx} style={{ fontWeight: 700 }}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          style={{
            backgroundColor: 'rgba(15, 23, 42, 0.07)',
            padding: '1px 4px',
            borderRadius: '4px',
            fontSize: '0.9em',
          }}
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return <em key={idx} style={{ color: '#475569' }}>{part.slice(1, -1)}</em>;
    }
    return part;
  });
}

function parseTableRow(line) {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

function isTableSeparator(line) {
  const trimmed = (line || '').trim();
  if (!trimmed.includes('|') && !trimmed.includes('-')) return false;
  const cells = parseTableRow(trimmed);
  return cells.length >= 2 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

function FormattedMessage({ text, isUser }) {
  if (!text) return null;
  const lines = text.split('\n');
  const blocks = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Detect fenced code block (```lang ... ```)
    if (line.trim().startsWith('```')) {
      const langLabel = line.trim().slice(3).trim();
      const codeLines = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length && lines[i].trim().startsWith('```')) {
        i++;
      }
      blocks.push({ type: 'code', lang: langLabel, code: codeLines.join('\n') });
      continue;
    }

    // Detect Markdown table: current line has pipes and next line is separator
    if (
      line.includes('|') &&
      i + 1 < lines.length &&
      isTableSeparator(lines[i + 1])
    ) {
      const headers = parseTableRow(line);
      const rows = [];
      i += 2;
      while (i < lines.length && lines[i].includes('|') && lines[i].trim() !== '') {
        rows.push(parseTableRow(lines[i]));
        i++;
      }
      blocks.push({ type: 'table', headers, rows });
      continue;
    }

    blocks.push({ type: 'line', text: line });
    i++;
  }

  return (
    <>
      {blocks.map((block, bIdx) => {
        if (block.type === 'code') {
          return (
            <div
              key={bIdx}
              style={{
                margin: '8px 0',
                borderRadius: '8px',
                overflow: 'hidden',
                border: '1px solid #334155',
                backgroundColor: '#0f172a',
                color: '#e2e8f0',
              }}
            >
              {block.lang && (
                <div
                  style={{
                    backgroundColor: '#1e293b',
                    color: '#94a3b8',
                    fontSize: '10px',
                    fontWeight: 600,
                    padding: '4px 10px',
                    textTransform: 'uppercase',
                    letterSpacing: '0.4px',
                  }}
                >
                  {block.lang}
                </div>
              )}
              <pre
                style={{
                  margin: 0,
                  padding: '10px',
                  overflowX: 'auto',
                  fontSize: '11.5px',
                  lineHeight: '1.45',
                  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
                }}
              >
                <code>{block.code}</code>
              </pre>
            </div>
          );
        }

        if (block.type === 'table') {
          return (
            <div
              key={bIdx}
              style={{
                overflowX: 'auto',
                margin: '8px 0',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                backgroundColor: '#ffffff',
              }}
            >
              <table
                style={{
                  width: '100%',
                  borderCollapse: 'collapse',
                  fontSize: '11.5px',
                  lineHeight: '1.35',
                  color: '#0f172a',
                  minWidth: '320px',
                }}
              >
                <thead>
                  <tr style={{ backgroundColor: '#0c3d6c', color: '#ffffff' }}>
                    {block.headers.map((h, hIdx) => (
                      <th
                        key={hIdx}
                        style={{
                          padding: '6px 8px',
                          textAlign: 'left',
                          fontWeight: 600,
                          whiteSpace: 'nowrap',
                          borderBottom: '1px solid #1e293b',
                        }}
                      >
                        {renderInlineMarkdown(h)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {block.rows.map((row, rIdx) => (
                    <tr
                      key={rIdx}
                      style={{
                        backgroundColor: rIdx % 2 === 0 ? '#ffffff' : '#f8fafc',
                        borderBottom: '1px solid #e2e8f0',
                      }}
                    >
                      {block.headers.map((_, cIdx) => (
                        <td
                          key={cIdx}
                          style={{
                            padding: '6px 8px',
                            verticalAlign: 'top',
                            fontWeight: cIdx === 0 ? 600 : 400,
                          }}
                        >
                          {renderInlineMarkdown(row[cIdx] || '-')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }

        const line = block.text;
        const trimmed = line.trim();

        if (/^#{1,3}\s+/.test(trimmed)) {
          const headingText = trimmed.replace(/^#{1,3}\s+/, '');
          return (
            <div
              key={bIdx}
              style={{
                fontWeight: 700,
                fontSize: '13.5px',
                margin: '6px 0 3px',
                color: isUser ? '#ffffff' : '#0c3d6c',
              }}
            >
              {renderInlineMarkdown(headingText)}
            </div>
          );
        }

        if (trimmed.startsWith('• ') || trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
          const content = trimmed.slice(2);
          return (
            <div key={bIdx} style={{ display: 'flex', gap: '6px', margin: '3px 0', alignItems: 'flex-start' }}>
              <span style={{ color: isUser ? '#7dd3fc' : '#0284c7', fontWeight: 'bold' }}>•</span>
              <span style={{ flex: 1 }}>{renderInlineMarkdown(content)}</span>
            </div>
          );
        }

        const numMatch = trimmed.match(/^(\d+)\.\s+(.*)$/);
        if (numMatch) {
          return (
            <div key={bIdx} style={{ display: 'flex', gap: '6px', margin: '3px 0', alignItems: 'flex-start' }}>
              <span style={{ color: isUser ? '#7dd3fc' : '#0c3d6c', fontWeight: 700 }}>{numMatch[1]}.</span>
              <span style={{ flex: 1 }}>{renderInlineMarkdown(numMatch[2])}</span>
            </div>
          );
        }

        return (
          <span
            key={bIdx}
            style={{
              display: 'block',
              minHeight: line === '' ? '7px' : 'auto',
              margin: '2px 0',
            }}
          >
            {renderInlineMarkdown(line)}
          </span>
        );
      })}
    </>
  );
}

export default function AIAssistant({ addToCart }) {
  const { t, language } = useLanguage();
  const { isLoggedIn, token, openAuth } = useAuth();
  const location = useLocation();
  const isAdmin = location.pathname.startsWith('/admin');

  const createWelcomeMessage = (isReset = false) => ({
    id: isReset ? 'welcome-reset' : 'welcome-1',
    sender: 'assistant',
    text: isReset
      ? t(
          'aiAssistant.resetMessage',
          'Started a fresh chat with **Niyanshu**. Ask me anything in any language about Niyansh Pharma products, symptoms, stock, or enquiries!'
        )
      : t(
          'aiAssistant.welcome',
          "Hello! I'm **Niyanshu**, Niyansh Pharma's intelligent AI assistant.\n\nAsk me in **English, Gujarati, Hindi, or any language** about medicines, symptoms (like fever or headache), live stock, trade schemes, supplier registration, or company details—I'll reply clearly in English!"
        ),
    timestamp: new Date().toISOString(),
    suggestedProducts: [],
    followUpSuggestions: [],
  });

  const [isOpen, setIsOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [sessionId, setSessionId] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_ACTIVE_ID_KEY) || createSessionId();
    } catch (_) {
      return createSessionId();
    }
  });
  const [savedSessions, setSavedSessions] = useState(() => {
    try {
      const raw = localStorage.getItem(STORAGE_SESSIONS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  });
  const [messages, setMessages] = useState(() => {
    try {
      const activeId = localStorage.getItem(STORAGE_ACTIVE_ID_KEY);
      const raw = localStorage.getItem(STORAGE_SESSIONS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      if (activeId && Array.isArray(parsed)) {
        const found = parsed.find((s) => s.id === activeId);
        if (found && Array.isArray(found.messages) && found.messages.length > 0) {
          return found.messages;
        }
      }
    } catch (_) {
      // Ignore storage read errors
    }
    return [createWelcomeMessage(false)];
  });

  const [inputMessage, setInputMessage] = useState('');
  const [attachedImage, setAttachedImage] = useState(null); // { previewUrl, base64, mimeType, name }
  const [uploadError, setUploadError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [addedItemIds, setAddedItemIds] = useState({});
  const [copiedMsgId, setCopiedMsgId] = useState(null);

  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const fileInputRef = useRef(null);

  const isStandalone =
    typeof window !== 'undefined' &&
    (window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true ||
      document.body.classList.contains('standalone-pwa'));

  const quickChips = [
    t('aiAssistant.chip1', 'What is Niyansh Pharma?'),
    t('aiAssistant.chip2', 'What products do you offer?'),
    t('aiAssistant.chip3', 'How can I become a supplier?'),
    t('aiAssistant.chip4', 'How can I contact your company?'),
    t('aiAssistant.chip5', 'Where can I find product information?'),
    t('aiAssistant.chip6', 'How can I apply for a job?'),
  ];

  // Persist current conversation safely to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_ACTIVE_ID_KEY, sessionId);
      const hasUserTurn = messages.some((m) => m.sender === 'user');
      if (!hasUserTurn) return;

      const firstUserMsg = messages.find((m) => m.sender === 'user');
      const title = (firstUserMsg?.text || 'Conversation').slice(0, 48);
      // Strip imagePreview base64 before storing in localStorage to avoid quota issues
      const compactMsgs = messages.slice(-30).map((m) => ({
        ...m,
        imagePreview: '',
      }));

      setSavedSessions((prev) => {
        const filtered = prev.filter((s) => s.id !== sessionId);
        const next = [{ id: sessionId, title, updatedAt: new Date().toISOString(), messages: compactMsgs }, ...filtered].slice(0, 12);
        try {
          localStorage.setItem(STORAGE_SESSIONS_KEY, JSON.stringify(next));
        } catch (_) {}
        return next;
      });
    } catch (_) {
      // Ignore storage errors
    }
  }, [messages, sessionId]);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen, isLoading]);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 200);
    }
  }, [isOpen]);

  // Auto-resize textarea cleanly for long messages
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 110)}px`;
  }, [inputMessage]);

  const handleImageSelect = (e) => {
    setUploadError('');
    const file = e.target.files?.[0];
    if (!file) return;

    const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type)) {
      setUploadError(t('aiAssistant.invalidImage', 'Please upload a JPG, PNG, or WEBP medicine photo.'));
      e.target.value = '';
      return;
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      setUploadError(t('aiAssistant.imageTooLarge', 'Image size must be under 4 MB.'));
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : '';
      if (base64) {
        setAttachedImage({
          previewUrl: dataUrl,
          base64,
          mimeType: file.type === 'image/jpg' ? 'image/jpeg' : file.type,
          name: file.name,
        });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const requestAIResponse = async ({ query, historyMessages, imageSnapshot }) => {
    const history = historyMessages
      .filter((m) => m.id !== 'welcome-1' && m.id !== 'welcome-reset')
      .slice(-16)
      .map((m) => ({
        role: m.sender === 'user' ? 'user' : 'model',
        text: m.text,
      }));

    const headers = { 'Content-Type': 'application/json' };
    const authToken = token || localStorage.getItem('niyansh_token');
    if (authToken) {
      headers.Authorization = `Bearer ${authToken}`;
    }

    const payload = {
      message: query,
      history,
      language,
      sessionId,
    };
    if (imageSnapshot) {
      payload.imageBase64 = imageSnapshot.base64;
      payload.imageMimeType = imageSnapshot.mimeType;
    }

    const res = await fetch('/api/ai/chat', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.reply || data.message || `Server returned ${res.status}`);
    }

    return data;
  };

  const handleSendMessage = async (textToSend) => {
    const query = (textToSend !== undefined ? textToSend : inputMessage).trim();
    if ((!query && !attachedImage) || isLoading) return;

    const imageSnapshot = attachedImage;
    const displayUserText = query || t('aiAssistant.photoUploaded', 'Identify this medicine photograph');

    const userMsg = {
      id: `user-${Date.now()}`,
      sender: 'user',
      text: displayUserText,
      imagePreview: imageSnapshot?.previewUrl || '',
      timestamp: new Date().toISOString(),
    };

    const prevMessages = [...messages];
    setMessages((prev) => [...prev, userMsg]);
    if (textToSend === undefined) setInputMessage('');
    setAttachedImage(null);
    setUploadError('');
    setShowHistory(false);
    setIsLoading(true);

    try {
      const data = await requestAIResponse({
        query: displayUserText,
        historyMessages: prevMessages,
        imageSnapshot,
      });

      const aiMsg = {
        id: `assistant-${Date.now()}`,
        sender: 'assistant',
        text: data.reply || 'Here is the verified information from Niyansh Pharma.',
        suggestedProducts: data.suggestedProducts || [],
        followUpSuggestions: data.followUpSuggestions || [],
        isAuthorised: Boolean(data.isAuthorised),
        timestamp: new Date().toISOString(),
      };

      setMessages((prev) => [...prev, aiMsg]);
    } catch (err) {
      console.error('AI chat error:', err);
      setMessages((prev) => [
        ...prev,
        {
          id: `error-${Date.now()}`,
          sender: 'assistant',
          isError: true,
          text:
            err.message && !err.message.startsWith('Server returned')
              ? err.message
              : 'I am momentarily having trouble connecting to the catalog server. Please try again or search directly in the Products section.',
          timestamp: new Date().toISOString(),
          suggestedProducts: [],
          followUpSuggestions: [],
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleRegenerateLast = async () => {
    if (isLoading) return;
    const lastUserIdx = [...messages].reverse().findIndex((m) => m.sender === 'user');
    if (lastUserIdx === -1) return;
    const actualUserIdx = messages.length - 1 - lastUserIdx;
    const lastUserMsg = messages[actualUserIdx];
    const historyBeforeUser = messages.slice(0, actualUserIdx);

    setMessages(messages.slice(0, actualUserIdx + 1));
    setIsLoading(true);

    try {
      const data = await requestAIResponse({
        query: lastUserMsg.text,
        historyMessages: historyBeforeUser,
        imageSnapshot: null,
      });

      setMessages((prev) => [
        ...prev,
        {
          id: `assistant-${Date.now()}`,
          sender: 'assistant',
          text: data.reply || 'Here is the updated response from Niyanshu.',
          suggestedProducts: data.suggestedProducts || [],
          followUpSuggestions: data.followUpSuggestions || [],
          isAuthorised: Boolean(data.isAuthorised),
          timestamp: new Date().toISOString(),
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `error-${Date.now()}`,
          sender: 'assistant',
          isError: true,
          text: 'Could not regenerate the response right now. Please try again.',
          timestamp: new Date().toISOString(),
          suggestedProducts: [],
          followUpSuggestions: [],
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopyMessage = async (msg) => {
    try {
      await navigator.clipboard.writeText(msg.text || '');
      setCopiedMsgId(msg.id);
      setTimeout(() => setCopiedMsgId(null), 2000);
    } catch (_) {
      // Clipboard fallback ignored
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const handleAddToCart = (product) => {
    if (!isLoggedIn && openAuth) {
      openAuth();
      return;
    }
    if (typeof addToCart === 'function') {
      const added = addToCart(product, 1);
      if (added === false) return;
      setAddedItemIds((prev) => ({ ...prev, [product._id]: true }));
      setTimeout(() => {
        setAddedItemIds((prev) => ({ ...prev, [product._id]: false }));
      }, 2500);
    }
  };

  const startNewChat = () => {
    const newId = createSessionId();
    setSessionId(newId);
    setAttachedImage(null);
    setUploadError('');
    setShowHistory(false);
    setMessages([createWelcomeMessage(false)]);
  };

  const resetChat = () => {
    const currentId = sessionId;
    setAttachedImage(null);
    setUploadError('');
    setShowHistory(false);
    setMessages([createWelcomeMessage(true)]);
    setSavedSessions((prev) => {
      const next = prev.filter((s) => s.id !== currentId);
      try {
        localStorage.setItem(STORAGE_SESSIONS_KEY, JSON.stringify(next));
      } catch (_) {}
      return next;
    });
    fetch(`/api/ai/history/${encodeURIComponent(currentId)}`, { method: 'DELETE' }).catch(() => {});
  };

  const loadSavedSession = (sess) => {
    if (!sess) return;
    setSessionId(sess.id);
    setMessages(sess.messages && sess.messages.length > 0 ? sess.messages : [createWelcomeMessage(false)]);
    setShowHistory(false);
  };

  const deleteSavedSession = (e, sessId) => {
    e.stopPropagation();
    setSavedSessions((prev) => {
      const next = prev.filter((s) => s.id !== sessId);
      try {
        localStorage.setItem(STORAGE_SESSIONS_KEY, JSON.stringify(next));
      } catch (_) {}
      return next;
    });
    if (sessId === sessionId) {
      startNewChat();
    }
  };

  return (
    <>
      {!isOpen && (
        <button
          onClick={() => setIsOpen(true)}
          aria-label={t('aiAssistant.title', 'Niyanshu')}
          title={t('aiAssistant.title', 'Niyanshu — Niyansh Pharma AI')}
          className="ai-chat-trigger ai-smart-trigger-btn"
        >
          <div className="ai-smart-icon-wrapper">
            <Sparkles size={20} className="ai-smart-sparkle" />
            <span className="ai-smart-ping" />
            <span className="ai-smart-dot" />
          </div>
          <span className="ai-smart-label">
            {t('aiAssistant.shortTitle', 'Ask Niyanshu')}
          </span>
        </button>
      )}

      <style>{`
        .ai-smart-trigger-btn {
          position: fixed;
          bottom: 24px;
          right: 24px;
          z-index: 9995;
          height: 48px;
          min-width: 48px;
          padding: 0;
          border-radius: 50px;
          border: 1.5px solid rgba(56, 189, 248, 0.45);
          background: linear-gradient(135deg, #092644 0%, #0c3d6c 50%, #0284c7 100%);
          color: #ffffff;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          box-shadow: 0 6px 20px rgba(12, 61, 108, 0.35), 0 0 12px rgba(56, 189, 248, 0.2);
          transition: all 0.32s cubic-bezier(0.16, 1, 0.3, 1);
          overflow: hidden;
          white-space: nowrap;
          animation: aiSmartAura 3.2s ease-in-out infinite;
        }

        @keyframes aiSmartAura {
          0%, 100% {
            box-shadow: 0 6px 20px rgba(12, 61, 108, 0.35), 0 0 0 0 rgba(56, 189, 248, 0.45);
          }
          50% {
            box-shadow: 0 8px 24px rgba(12, 61, 108, 0.45), 0 0 0 6px rgba(56, 189, 248, 0);
          }
        }

        @keyframes niyanshuMsgIn {
          from { opacity: 0; transform: translateY(6px); }
          to { opacity: 1; transform: translateY(0); }
        }

        @keyframes niyanshuTypingDot {
          0%, 80%, 100% { transform: scale(0.7); opacity: 0.45; }
          40% { transform: scale(1.1); opacity: 1; }
        }

        .niyanshu-msg-anim {
          animation: niyanshuMsgIn 0.2s ease-out;
        }

        .niyanshu-typing-dot {
          width: 6px;
          height: 6px;
          border-radius: 50%;
          background-color: #0284c7;
          display: inline-block;
          animation: niyanshuTypingDot 1.3s infinite ease-in-out;
        }

        .ai-smart-icon-wrapper {
          position: relative;
          width: 48px;
          height: 48px;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }

        .ai-smart-sparkle {
          color: #38bdf8;
          filter: drop-shadow(0 0 4px rgba(56, 189, 248, 0.6));
          transition: transform 0.3s ease;
        }

        .ai-smart-dot {
          position: absolute;
          top: 9px;
          right: 9px;
          width: 7.5px;
          height: 7.5px;
          background-color: #22c55e;
          border-radius: 50%;
          border: 1.5px solid #092644;
        }

        .ai-smart-ping {
          position: absolute;
          top: 9px;
          right: 9px;
          width: 7.5px;
          height: 7.5px;
          background-color: #4ade80;
          border-radius: 50%;
          animation: ping 2s cubic-bezier(0, 0, 0.2, 1) infinite;
          opacity: 0.75;
          pointer-events: none;
        }

        .ai-smart-label {
          display: inline-block;
          max-width: 0;
          opacity: 0;
          overflow: hidden;
          font-size: 13.5px;
          font-weight: 700;
          letter-spacing: 0.2px;
          color: #ffffff;
          transition: max-width 0.32s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.22s ease, padding 0.32s ease;
          pointer-events: none;
          padding: 0;
        }

        @media (hover: hover) and (min-width: 769px) {
          .ai-smart-trigger-btn:hover {
            padding-right: 15px;
            transform: translateY(-2px);
            box-shadow: 0 8px 26px rgba(2, 132, 199, 0.45), 0 0 16px rgba(56, 189, 248, 0.35);
            border-color: rgba(56, 189, 248, 0.75);
          }
          .ai-smart-trigger-btn:hover .ai-smart-sparkle {
            transform: scale(1.1) rotate(6deg);
          }
          .ai-smart-trigger-btn:hover .ai-smart-label {
            max-width: 130px;
            opacity: 1;
            padding-left: 2px;
          }
        }

        .ai-chat-window .ai-header-title {
          color: #ffffff !important;
          font-size: 15.5px !important;
          line-height: 1.25 !important;
        }

        .ai-chat-window .ai-header-subtitle {
          color: #cbd5e1 !important;
          font-size: 11px !important;
          line-height: 1.3 !important;
        }

        .ai-chat-window .ai-assistant-bubble,
        .ai-chat-window .ai-assistant-bubble p,
        .ai-chat-window .ai-assistant-bubble strong,
        .ai-chat-window .ai-assistant-bubble b {
          color: #1e293b !important;
        }

        .ai-chat-window .ai-assistant-bubble table thead th,
        .ai-chat-window .ai-assistant-bubble table thead th * {
          color: #ffffff !important;
        }

        .ai-chat-window .ai-assistant-bubble pre,
        .ai-chat-window .ai-assistant-bubble pre code {
          color: #e2e8f0 !important;
        }

        .ai-chat-window .ai-user-bubble,
        .ai-chat-window .ai-user-bubble p,
        .ai-chat-window .ai-user-bubble strong,
        .ai-chat-window .ai-user-bubble b {
          color: #ffffff !important;
        }

        .ai-chat-window .ai-chat-input,
        .ai-chat-window .ai-chat-input::placeholder {
          text-transform: none !important;
        }

        @media (max-width: 768px) {
          .ai-smart-trigger-btn {
            width: 46px !important;
            height: 46px !important;
            min-width: 46px !important;
            padding: 0 !important;
            border-radius: 50% !important;
            display: flex !important;
            align-items: center !important;
            justify-content: center !important;
            bottom: ${isAdmin ? 'calc(16px + env(safe-area-inset-bottom, 0px))' : isStandalone ? 'calc(76px + env(safe-area-inset-bottom, 0px))' : 'calc(16px + env(safe-area-inset-bottom, 0px))'} !important;
            right: max(14px, env(safe-area-inset-right, 14px)) !important;
            box-shadow: 0 4px 18px rgba(12, 61, 108, 0.45) !important;
          }
          .ai-smart-icon-wrapper {
            width: 46px !important;
            height: 46px !important;
          }
          .ai-smart-label {
            display: none !important;
          }
          .ai-chat-window {
            bottom: ${isAdmin ? 'calc(16px + env(safe-area-inset-bottom, 0px))' : isStandalone ? 'calc(76px + env(safe-area-inset-bottom, 0px))' : 'calc(16px + env(safe-area-inset-bottom, 0px))'} !important;
            right: max(10px, env(safe-area-inset-right, 10px)) !important;
            left: max(10px, env(safe-area-inset-left, 10px)) !important;
            width: auto !important;
            max-width: none !important;
            height: min(80vh, 80dvh) !important;
            max-height: 600px !important;
          }
        }
      `}</style>

      {isOpen && (
        <div
          data-lenis-prevent
          className="ai-chat-window"
          style={{
            position: 'fixed',
            bottom: '24px',
            right: '24px',
            width: isExpanded ? '680px' : '440px',
            maxWidth: 'calc(100vw - 32px)',
            height: isExpanded ? '720px' : '620px',
            maxHeight: 'calc(100dvh - 72px)',
            backgroundColor: '#ffffff',
            borderRadius: '16px',
            boxShadow: '0 20px 50px rgba(12, 61, 108, 0.24), 0 0 0 1px rgba(12, 61, 108, 0.08)',
            display: 'flex',
            flexDirection: 'column',
            zIndex: 10000,
            overflow: 'hidden',
            overscrollBehavior: 'contain',
            fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
            transition: 'width 0.22s ease, height 0.22s ease',
            animation: 'aiModalPop 0.25s cubic-bezier(0.16, 1, 0.3, 1) forwards',
          }}
        >
          {/* Header */}
          <div
            style={{
              background: 'linear-gradient(135deg, #0c3d6c 0%, #164e63 100%)',
              color: '#ffffff',
              padding: '12px 14px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              boxShadow: '0 2px 10px rgba(0, 0, 0, 0.1)',
              flexShrink: 0,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
              <div
                style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '10px',
                  backgroundColor: 'rgba(255, 255, 255, 0.15)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  border: '1px solid rgba(255, 255, 255, 0.2)',
                  flexShrink: 0,
                }}
              >
                <Bot size={20} style={{ color: '#38bdf8' }} />
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                  <h3
                    className="ai-header-title"
                    style={{ margin: 0, fontSize: '15.5px', fontWeight: 700, letterSpacing: '0.2px', color: '#ffffff' }}
                  >
                    {t('aiAssistant.title', 'Niyanshu')}
                  </h3>
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      fontSize: '10px',
                      backgroundColor: 'rgba(74, 222, 128, 0.2)',
                      color: '#4ade80',
                      padding: '2px 6px',
                      borderRadius: '10px',
                      fontWeight: 600,
                    }}
                  >
                    <span style={{ width: '5px', height: '5px', borderRadius: '50%', backgroundColor: '#4ade80' }} />
                    {t('aiAssistant.online', 'Online')}
                  </span>
                </div>
                <p
                  className="ai-header-subtitle"
                  style={{ margin: 0, fontSize: '11px', color: '#cbd5e1', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
                >
                  {t('aiAssistant.subtitle', 'Niyansh Pharma Intelligent AI Assistant')}
                </p>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '2px', flexShrink: 0 }}>
              <button
                onClick={startNewChat}
                title="New Chat"
                aria-label="New Chat"
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#cbd5e1',
                  cursor: 'pointer',
                  padding: '6px',
                  borderRadius: '6px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.15)')}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
              >
                <Plus size={16} />
              </button>

              <button
                onClick={() => setShowHistory((prev) => !prev)}
                title="Conversation History"
                aria-label="Conversation History"
                style={{
                  background: showHistory ? 'rgba(255, 255, 255, 0.2)' : 'transparent',
                  border: 'none',
                  color: '#cbd5e1',
                  cursor: 'pointer',
                  padding: '6px',
                  borderRadius: '6px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.15)')}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = showHistory ? 'rgba(255, 255, 255, 0.2)' : 'transparent')}
              >
                <History size={15} />
              </button>

              <button
                onClick={() => setIsExpanded((prev) => !prev)}
                title={isExpanded ? 'Compact View' : 'Expand View'}
                aria-label={isExpanded ? 'Compact View' : 'Expand View'}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#cbd5e1',
                  cursor: 'pointer',
                  padding: '6px',
                  borderRadius: '6px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.15)')}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
              >
                {isExpanded ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
              </button>

              <button
                onClick={resetChat}
                title="Clear Chat"
                aria-label="Clear Chat"
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#cbd5e1',
                  cursor: 'pointer',
                  padding: '6px',
                  borderRadius: '6px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.15)')}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
              >
                <RefreshCw size={15} />
              </button>

              <button
                onClick={() => setIsOpen(false)}
                title="Close"
                aria-label="Close"
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#ffffff',
                  cursor: 'pointer',
                  padding: '6px',
                  borderRadius: '6px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.15)')}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
              >
                <X size={18} />
              </button>
            </div>
          </div>

          {/* Auth Mode Banner */}
          <div
            style={{
              padding: '5px 14px',
              backgroundColor: isLoggedIn ? '#ecfdf5' : '#f1f5f9',
              borderBottom: '1px solid #e2e8f0',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: '10.5px',
              color: isLoggedIn ? '#065f46' : '#475569',
            }}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: '5px', fontWeight: 600 }}>
              {isLoggedIn ? <ShieldCheck size={12} color="#059669" /> : <Lock size={11} color="#64748b" />}
              {isLoggedIn
                ? t('aiAssistant.wholesaleMode', 'Authorised Chemist Mode — Live PTR, Stock & Schemes Active')
                : t('aiAssistant.publicMode', 'Catalog Mode — Login for Wholesale PTR & Batch Stock')}
            </span>
            {!isLoggedIn && openAuth && (
              <button
                type="button"
                onClick={openAuth}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#0c3d6c',
                  fontWeight: 700,
                  fontSize: '10.5px',
                  cursor: 'pointer',
                  textDecoration: 'underline',
                  padding: 0,
                }}
              >
                {t('aiAssistant.loginBtn', 'Login')}
              </button>
            )}
          </div>

          {/* Optional Conversation History Drawer */}
          {showHistory && (
            <div
              data-lenis-prevent
              style={{
                backgroundColor: '#f1f5f9',
                borderBottom: '1px solid #cbd5e1',
                maxHeight: '190px',
                overflowY: 'auto',
                overscrollBehavior: 'contain',
                flexShrink: 0,
                padding: '10px 12px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <span style={{ fontSize: '11px', fontWeight: 700, color: '#0c3d6c' }}>
                  Recent Conversations ({savedSessions.length})
                </span>
                <button
                  type="button"
                  onClick={startNewChat}
                  style={{
                    fontSize: '11px',
                    fontWeight: 600,
                    color: '#0284c7',
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                  }}
                >
                  + New Chat
                </button>
              </div>
              {savedSessions.length === 0 ? (
                <div style={{ fontSize: '11.5px', color: '#64748b', padding: '4px 0' }}>
                  No saved conversations yet. Start chatting with Niyanshu!
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  {savedSessions.map((sess) => (
                    <div
                      key={sess.id}
                      onClick={() => loadSavedSession(sess)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '8px',
                        padding: '6px 8px',
                        borderRadius: '8px',
                        backgroundColor: sess.id === sessionId ? '#e0f2fe' : '#ffffff',
                        border: `1px solid ${sess.id === sessionId ? '#7dd3fc' : '#e2e8f0'}`,
                        cursor: 'pointer',
                      }}
                    >
                      <span
                        style={{
                          fontSize: '11.5px',
                          fontWeight: sess.id === sessionId ? 700 : 500,
                          color: '#0f172a',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          flex: 1,
                        }}
                      >
                        {sess.title}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => deleteSavedSession(e, sess.id)}
                        title="Delete conversation"
                        style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: '2px' }}
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Messages Container */}
          <div
            data-lenis-prevent
            style={{
              flex: 1,
              minHeight: 0,
              overflowY: 'auto',
              WebkitOverflowScrolling: 'touch',
              overscrollBehavior: 'contain',
              padding: '14px',
              backgroundColor: '#f8fafc',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            {messages.map((msg, msgIdx) => {
              const isLatestAssistant =
                msg.sender === 'assistant' && msgIdx === messages.length - 1;
              const isWelcome = msg.id === 'welcome-1' || msg.id === 'welcome-reset';
              const hasUserBefore = messages.slice(0, msgIdx).some((m) => m.sender === 'user');

              return (
                <div
                  key={msg.id}
                  className="niyanshu-msg-anim"
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: msg.sender === 'user' ? 'flex-end' : 'flex-start',
                  }}
                >
                  <div
                    className={msg.sender === 'user' ? 'ai-user-bubble' : 'ai-assistant-bubble'}
                    style={{
                      maxWidth: msg.sender === 'user' ? '85%' : '94%',
                      padding: '10px 13px',
                      borderRadius: msg.sender === 'user' ? '14px 14px 2px 14px' : '14px 14px 14px 2px',
                      backgroundColor: msg.sender === 'user' ? '#0c3d6c' : msg.isError ? '#fef2f2' : '#ffffff',
                      color: msg.sender === 'user' ? '#ffffff' : '#1e293b',
                      fontSize: '13px',
                      lineHeight: '1.5',
                      boxShadow: msg.sender === 'user' ? '0 2px 8px rgba(12, 61, 108, 0.2)' : '0 2px 6px rgba(0, 0, 0, 0.05)',
                      border: msg.sender === 'user' ? 'none' : msg.isError ? '1px solid #fecaca' : '1px solid #e2e8f0',
                      wordBreak: 'break-word',
                    }}
                  >
                    {msg.imagePreview && (
                      <img
                        src={msg.imagePreview}
                        alt="Uploaded medicine"
                        style={{
                          maxWidth: '180px',
                          maxHeight: '140px',
                          borderRadius: '8px',
                          marginBottom: '6px',
                          display: 'block',
                          objectFit: 'cover',
                        }}
                      />
                    )}
                    <FormattedMessage text={msg.text} isUser={msg.sender === 'user'} />

                    {/* Action row for assistant messages: Copy & Regenerate */}
                    {msg.sender === 'assistant' && !isWelcome && (
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '10px',
                          marginTop: '8px',
                          paddingTop: '6px',
                          borderTop: '1px solid #f1f5f9',
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => handleCopyMessage(msg)}
                          title="Copy response"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            background: 'none',
                            border: 'none',
                            color: copiedMsgId === msg.id ? '#15803d' : '#64748b',
                            fontSize: '10.5px',
                            fontWeight: 600,
                            cursor: 'pointer',
                            padding: 0,
                          }}
                        >
                          {copiedMsgId === msg.id ? <Check size={11} /> : <Copy size={11} />}
                          {copiedMsgId === msg.id ? 'Copied' : 'Copy'}
                        </button>

                        {isLatestAssistant && hasUserBefore && !isLoading && (
                          <button
                            type="button"
                            onClick={handleRegenerateLast}
                            title="Regenerate response"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              background: 'none',
                              border: 'none',
                              color: '#64748b',
                              fontSize: '10.5px',
                              fontWeight: 600,
                              cursor: 'pointer',
                              padding: 0,
                            }}
                          >
                            <RotateCcw size={11} />
                            Regenerate
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Suggested Products mini-cards */}
                  {msg.suggestedProducts && msg.suggestedProducts.length > 0 && (
                    <div
                      style={{
                        width: '100%',
                        marginTop: '8px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '7px',
                      }}
                    >
                      <div style={{ fontSize: '11px', fontWeight: 600, color: '#64748b', display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <Package size={12} />
                        {t('aiAssistant.matchingProducts', 'Matching Catalog Products:')}
                      </div>
                      {msg.suggestedProducts.map((prod) => (
                        <div
                          key={prod._id || prod.name}
                          style={{
                            backgroundColor: '#ffffff',
                            border: '1px solid #e2e8f0',
                            borderRadius: '10px',
                            padding: '10px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '10px',
                            boxShadow: '0 2px 5px rgba(0,0,0,0.03)',
                          }}
                        >
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                              <span style={{ fontWeight: 700, fontSize: '12.5px', color: '#0f172a' }}>
                                {prod.name}
                              </span>
                              {prod.scheme && (
                                <span
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '3px',
                                    fontSize: '10px',
                                    padding: '1px 6px',
                                    borderRadius: '4px',
                                    backgroundColor: '#fef3c7',
                                    color: '#b45309',
                                    fontWeight: 700,
                                  }}
                                >
                                  <Tag size={10} />
                                  {prod.scheme}
                                </span>
                              )}
                            </div>

                            {prod.composition && (
                              <div
                                style={{
                                  fontSize: '11px',
                                  color: '#0369a1',
                                  marginTop: '2px',
                                  whiteSpace: 'nowrap',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                }}
                                title={prod.composition}
                              >
                                {prod.composition}
                              </div>
                            )}

                            <div style={{ fontSize: '11px', color: '#64748b', display: 'flex', gap: '5px', alignItems: 'center', marginTop: '2px', flexWrap: 'wrap' }}>
                              <span>{prod.company || prod.brand}</span>
                              <span>•</span>
                              <span>{prod.form || 'Tablet'}</span>
                              <span>•</span>
                              <span>{prod.packing || 'Std'}</span>
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '5px', flexWrap: 'wrap' }}>
                              {prod.price > 0 ? (
                                <span style={{ fontWeight: 700, fontSize: '12px', color: '#0c3d6c' }}>
                                  PTR ₹{prod.price}
                                  {prod.mrp > 0 ? (
                                    <span style={{ fontWeight: 500, color: '#64748b', marginLeft: '5px', fontSize: '11px' }}>
                                      (MRP ₹{prod.mrp})
                                    </span>
                                  ) : null}
                                </span>
                              ) : prod.mrp > 0 ? (
                                <span style={{ fontWeight: 700, fontSize: '12px', color: '#0c3d6c' }}>
                                  MRP ₹{prod.mrp}
                                </span>
                              ) : (
                                <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>
                                  {t('aiAssistant.priceOnEnquiry', 'Price on enquiry')}
                                </span>
                              )}

                              <span
                                style={{
                                  fontSize: '10px',
                                  padding: '1px 6px',
                                  borderRadius: '4px',
                                  backgroundColor: prod.inStock ? '#dcfce7' : '#fee2e2',
                                  color: prod.inStock ? '#15803d' : '#b91c1c',
                                  fontWeight: 600,
                                }}
                              >
                                {prod.inStock
                                  ? `${t('products.inStock', 'In Stock')}${prod.stockQuantity ? ` (${prod.stockQuantity})` : ''}`
                                  : t('products.outOfStock', 'Out of Stock')}
                              </span>
                            </div>
                          </div>

                          {addToCart && (
                            <button
                              onClick={() => handleAddToCart(prod)}
                              disabled={!prod.inStock}
                              style={{
                                backgroundColor: addedItemIds[prod._id] ? '#15803d' : '#0c3d6c',
                                color: '#ffffff',
                                border: 'none',
                                borderRadius: '8px',
                                padding: '6px 10px',
                                fontSize: '11px',
                                fontWeight: 600,
                                cursor: prod.inStock ? 'pointer' : 'not-allowed',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '4px',
                                opacity: prod.inStock ? 1 : 0.55,
                                transition: 'all 0.2s',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {addedItemIds[prod._id] ? (
                                <>
                                  <Check size={12} />
                                  {t('aiAssistant.added', 'Added')}
                                </>
                              ) : (
                                <>
                                  <ShoppingBag size={12} />
                                  {t('aiAssistant.addCart', '+ Cart')}
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Dynamic Follow-Up Chips on latest assistant message */}
                  {isLatestAssistant &&
                    msg.followUpSuggestions &&
                    msg.followUpSuggestions.length > 0 &&
                    !isLoading && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', marginTop: '7px' }}>
                        {msg.followUpSuggestions.map((fChip, fIdx) => (
                          <button
                            key={fIdx}
                            onClick={() => handleSendMessage(fChip)}
                            style={{
                              backgroundColor: '#e0f2fe',
                              border: '1px solid #bae6fd',
                              borderRadius: '12px',
                              padding: '4px 9px',
                              fontSize: '11px',
                              fontWeight: 600,
                              color: '#0369a1',
                              cursor: 'pointer',
                            }}
                          >
                            {fChip}
                          </button>
                        ))}
                      </div>
                    )}

                  <span style={{ fontSize: '10px', color: '#94a3b8', marginTop: '3px', padding: '0 4px' }}>
                    {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              );
            })}

            {isLoading && (
              <div className="niyanshu-msg-anim" style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '4px 2px' }}>
                <div
                  style={{
                    backgroundColor: '#ffffff',
                    border: '1px solid #e2e8f0',
                    borderRadius: '14px 14px 14px 2px',
                    padding: '10px 14px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    boxShadow: '0 2px 6px rgba(0, 0, 0, 0.05)',
                  }}
                >
                  <span style={{ display: 'inline-flex', gap: '4px', alignItems: 'center' }}>
                    <span className="niyanshu-typing-dot" style={{ animationDelay: '0s' }} />
                    <span className="niyanshu-typing-dot" style={{ animationDelay: '0.18s' }} />
                    <span className="niyanshu-typing-dot" style={{ animationDelay: '0.36s' }} />
                  </span>
                  <span style={{ fontSize: '12px', color: '#64748b', fontWeight: 500 }}>
                    {t('aiAssistant.consulting', 'Niyanshu is thinking...')}
                  </span>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Quick Suggestion Chips */}
          <div
            style={{
              padding: '6px 12px',
              backgroundColor: '#ffffff',
              borderTop: '1px solid #f1f5f9',
              display: 'flex',
              gap: '6px',
              overflowX: 'auto',
              scrollbarWidth: 'none',
            }}
          >
            {quickChips.map((chip, idx) => (
              <button
                key={idx}
                onClick={() => handleSendMessage(chip)}
                style={{
                  backgroundColor: '#f1f5f9',
                  border: '1px solid #e2e8f0',
                  borderRadius: '14px',
                  padding: '4px 10px',
                  fontSize: '11px',
                  color: '#334155',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  transition: 'background-color 0.2s',
                  flexShrink: 0,
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.backgroundColor = '#e2e8f0';
                  e.currentTarget.style.color = '#0c3d6c';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = '#f1f5f9';
                  e.currentTarget.style.color = '#334155';
                }}
              >
                {chip}
              </button>
            ))}
          </div>

          {/* Input Footer */}
          <div
            style={{
              padding: '10px 12px',
              backgroundColor: '#ffffff',
              borderTop: '1px solid #e2e8f0',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
            }}
          >
            {uploadError && (
              <div style={{ fontSize: '11px', color: '#b91c1c', padding: '0 2px' }}>
                {uploadError}
              </div>
            )}

            {attachedImage && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  backgroundColor: '#f1f5f9',
                  border: '1px solid #cbd5e1',
                  borderRadius: '8px',
                  padding: '4px 8px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                  <img
                    src={attachedImage.previewUrl}
                    alt="Medicine preview"
                    style={{ width: '30px', height: '30px', borderRadius: '6px', objectFit: 'cover' }}
                  />
                  <span style={{ fontSize: '11px', color: '#334155', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {attachedImage.name}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setAttachedImage(null)}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b', padding: '2px' }}
                  title="Remove photo"
                >
                  <X size={14} />
                </button>
              </div>
            )}

            <div style={{ display: 'flex', gap: '6px', alignItems: 'flex-end' }}>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleImageSelect}
                style={{ display: 'none' }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isLoading}
                title={t('aiAssistant.uploadPhoto', 'Upload medicine photo')}
                aria-label={t('aiAssistant.uploadPhoto', 'Upload medicine photo')}
                style={{
                  backgroundColor: '#f1f5f9',
                  color: '#0c3d6c',
                  border: '1px solid #cbd5e1',
                  borderRadius: '10px',
                  width: '38px',
                  height: '38px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: isLoading ? 'not-allowed' : 'pointer',
                  flexShrink: 0,
                }}
              >
                <Camera size={17} />
              </button>

              <textarea
                ref={inputRef}
                rows={1}
                className="no-uppercase ai-chat-input"
                data-no-uppercase="true"
                value={inputMessage}
                onChange={(e) => setInputMessage(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={t('aiAssistant.inputPlaceholder', 'Ask Niyanshu in any language (e.g. tav, headache, supplier, stock)...')}
                disabled={isLoading}
                style={{
                  flex: 1,
                  padding: '9px 12px',
                  fontSize: '13px',
                  lineHeight: '1.4',
                  textTransform: 'none',
                  border: '1px solid #cbd5e1',
                  borderRadius: '10px',
                  outline: 'none',
                  backgroundColor: '#f8fafc',
                  color: '#0f172a',
                  resize: 'none',
                  overflowY: 'auto',
                  maxHeight: '110px',
                  fontFamily: 'inherit',
                  transition: 'border-color 0.2s',
                }}
                onFocus={(e) => (e.target.style.borderColor = '#0c3d6c')}
                onBlur={(e) => (e.target.style.borderColor = '#cbd5e1')}
              />

              <button
                onClick={() => handleSendMessage()}
                disabled={(!inputMessage.trim() && !attachedImage) || isLoading}
                aria-label="Send Message"
                style={{
                  backgroundColor: (inputMessage.trim() || attachedImage) && !isLoading ? '#0c3d6c' : '#cbd5e1',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '10px',
                  width: '38px',
                  height: '38px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: (inputMessage.trim() || attachedImage) && !isLoading ? 'pointer' : 'not-allowed',
                  transition: 'all 0.2s',
                  flexShrink: 0,
                }}
              >
                <Send size={16} />
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}>
              <Info size={10} style={{ color: '#94a3b8' }} />
              <span style={{ fontSize: '10px', color: '#94a3b8' }}>
                {t('aiAssistant.disclaimer', 'For licensed B2B wholesale enquiries. Not direct consumer medical advice.')}
              </span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
