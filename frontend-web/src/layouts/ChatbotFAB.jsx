import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, Button, Form, Badge } from 'react-bootstrap';
import { Bot, X, Minus, Send, Mic, Volume2, Leaf, History, Plus, Trash2, MessageSquare } from 'lucide-react';
import { useFarmMind } from '../context/FarmMindContext';

const WELCOME_MESSAGES = {
  en: 'Namaste! I am your FarmMind helper. Tell me about leaf spots, pests, sprays, or harvest time in simple words.',
  hi: 'नमस्ते! मैं आपका FarmMind साथी हूँ। पत्तियों के दाग, कीड़े, छिड़काव या कटाई के बारे में आसान भाषा में पूछें।',
  mr: 'नमस्कार! मी तुमचा FarmMind मदतनीस आहे. पानांवरील डाग, कीड, फवारणी किंवा काढणीबद्दल सोप्या शब्दांत विचारा.',
};

const ChatbotFAB = () => {
  const navigate = useNavigate();
  const chatBodyRef = useRef(null);
  const {
    speak,
    startVoiceInput,
    activeCrop,
    language,
    t,
    assistantThreads,
    activeAssistantThread,
    createAssistantThread,
    selectAssistantThread,
    deleteAssistantThread,
    sendAssistantMessage,
  } = useFarmMind();

  const [isOpen, setIsOpen] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [listening, setListening] = useState(false);
  const [sending, setSending] = useState(false);
  const [voiceErr, setVoiceErr] = useState('');
  const [input, setInput] = useState('');

  const threadMessages = activeAssistantThread?.messages || [];
  const displayMessages = threadMessages.length > 0
    ? threadMessages
    : [{ id: 'welcome', text: WELCOME_MESSAGES[language] || WELCOME_MESSAGES.en, sender: 'ai', tag: 'FarmMind AI' }];

  useEffect(() => {
    if (isOpen && !showHistory && chatBodyRef.current) {
      chatBodyRef.current.scrollTop = chatBodyRef.current.scrollHeight;
    }
  }, [isOpen, showHistory, threadMessages.length, sending]);

  const handleNewChat = () => {
    createAssistantThread(activeCrop?.name || 'Cotton');
    setShowHistory(false);
    setVoiceErr('');
  };

  const handleSend = async (text, { fromVoice = false } = {}) => {
    const clean = String(text || '').trim();
    if (!clean || sending) return;
    setVoiceErr('');
    setShowHistory(false);
    setInput('');
    setSending(true);
    try {
      const res = await sendAssistantMessage({
        text: clean,
        crop: activeCrop?.name || 'Cotton',
        threadId: activeAssistantThread?.id || null,
      });
      if (fromVoice && res?.text) {
        speak(res.text);
      }
    } finally {
      setSending(false);
    }
  };

  const handleVoice = () => {
    setVoiceErr('');
    setListening(true);
    startVoiceInput(
      (transcript) => {
        setListening(false);
        handleSend(transcript, { fromVoice: true });
      },
      (errMsg) => {
        setListening(false);
        if (errMsg && errMsg !== 'cancelled') {
          setVoiceErr(errMsg);
        }
      }
    );
  };

  return (
    <div className="position-fixed" style={{ bottom: '5.35rem', right: '0.85rem', zIndex: 1040 }}>
      {isOpen ? (
        <Card className="shadow-lg border-0 overflow-hidden" style={{ width: 356, maxWidth: '92vw', borderRadius: '1rem' }}>
          <Card.Header className="text-white d-flex justify-content-between align-items-center gap-2 py-2 px-3" style={{ backgroundColor: 'var(--fm-primary)' }}>
            <div className="d-flex align-items-center gap-2 flex-grow-1 min-w-0 overflow-hidden">
              <Bot size={20} className="flex-shrink-0" />
              <div className="min-w-0 flex-grow-1">
                <div className="fw-bold small text-truncate">
                  {showHistory
                    ? `Saved Chats (${assistantThreads.length})`
                    : (activeAssistantThread?.title && activeAssistantThread.title !== 'New Chat'
                        ? activeAssistantThread.title
                        : `${t('appTitle')} Assistant`)}
                </div>
                <div style={{ fontSize: 10 }} className="opacity-75 text-truncate">
                  {activeCrop?.name || 'Cotton'} • Auto-Saved History
                </div>
              </div>
            </div>
            <div className="d-flex align-items-center gap-1 flex-shrink-0">
              <Button
                size="sm"
                variant="outline-light"
                className="rounded-circle p-0 d-inline-flex align-items-center justify-content-center"
                style={{ width: 28, height: 28, minHeight: 28 }}
                onClick={() => setIsOpen(false)}
                aria-label="Minimize assistant"
                title="Minimize assistant"
              >
                <Minus size={15} />
              </Button>
              <Button
                size="sm"
                variant="light"
                className="rounded-circle p-0 d-inline-flex align-items-center justify-content-center border-0"
                style={{ width: 28, height: 28, minHeight: 28, color: 'var(--fm-primary)' }}
                onClick={() => setIsOpen(false)}
                aria-label="Close assistant"
                title="Minimize / Close"
              >
                <X size={15} />
              </Button>
            </div>
          </Card.Header>

          <div className="bg-white border-bottom px-2 py-1 d-flex justify-content-between align-items-center gap-2">
            <div className="d-flex align-items-center gap-1">
              <Button
                size="sm"
                variant={showHistory ? 'success' : 'light'}
                className="border py-1 px-2 d-inline-flex align-items-center gap-1 fw-semibold"
                style={{ fontSize: 11, minHeight: 26 }}
                onClick={() => setShowHistory((v) => !v)}
                aria-label="Toggle saved chat history"
                title="View all saved chats"
              >
                <History size={12} />
                <span>Chats ({assistantThreads.length})</span>
              </Button>
              <Button
                size="sm"
                variant="light"
                className="border py-1 px-2 d-inline-flex align-items-center gap-1 fw-semibold"
                style={{ fontSize: 11, minHeight: 26 }}
                onClick={handleNewChat}
                aria-label="Start new chat"
                title="Start a new chat"
              >
                <Plus size={12} /> New
              </Button>
            </div>
            <Button
              variant="link"
              size="sm"
              className="p-0 fw-bold text-decoration-none text-nowrap"
              style={{ fontSize: 11, color: 'var(--fm-primary)' }}
              onClick={() => {
                setIsOpen(false);
                navigate('/ai-doctor');
              }}
            >
              AI Doctor →
            </Button>
          </div>

          {showHistory ? (
            <Card.Body className="p-2 overflow-auto d-flex flex-column gap-2" style={{ height: 286, backgroundColor: '#F8F7F1' }}>
              <Button
                size="sm"
                className="btn-fm-lime w-100 d-flex align-items-center justify-content-center gap-1 fw-bold"
                style={{ minHeight: 34 }}
                onClick={handleNewChat}
              >
                <Plus size={14} /> Start New FarmMind AI Chat
              </Button>
              {assistantThreads.length === 0 ? (
                <div className="text-center small p-4" style={{ color: 'var(--fm-text-muted)' }}>
                  No saved chats yet. Ask a question to save your first conversation automatically.
                </div>
              ) : (
                assistantThreads.map((th) => {
                  const isActive = activeAssistantThread?.id === th.id;
                  const lastMsg = th.messages?.[th.messages.length - 1];
                  return (
                    <div
                      key={th.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        selectAssistantThread(th.id);
                        setShowHistory(false);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          selectAssistantThread(th.id);
                          setShowHistory(false);
                        }
                      }}
                      className={`p-2 rounded-3 border bg-white d-flex justify-content-between align-items-start gap-2 ${
                        isActive ? 'border-success border-2' : ''
                      }`}
                      style={{ cursor: 'pointer' }}
                    >
                      <div className="min-w-0 flex-grow-1">
                        <div className="d-flex align-items-center gap-1 mb-1">
                          <MessageSquare size={12} style={{ color: 'var(--fm-primary)' }} />
                          <span className="small fw-bold text-truncate">{th.title || 'New Chat'}</span>
                        </div>
                        <div className="text-truncate" style={{ fontSize: 11, color: 'var(--fm-text-muted)' }}>
                          {lastMsg?.text || 'Empty conversation'}
                        </div>
                        <div className="d-flex align-items-center gap-2 mt-1" style={{ fontSize: 10, color: 'var(--fm-text-muted)' }}>
                          <Badge pill className="fm-badge-fresh" style={{ fontSize: 9 }}>{th.cropName || 'Cotton'}</Badge>
                          <span>{th.messages?.length || 0} msgs</span>
                          <span>{String(th.updatedAt || '').slice(0, 10)}</span>
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="link"
                        className="text-danger p-1 flex-shrink-0"
                        aria-label="Delete saved chat"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteAssistantThread(th.id);
                        }}
                      >
                        <Trash2 size={14} />
                      </Button>
                    </div>
                  );
                })
              )}
            </Card.Body>
          ) : (
            <Card.Body ref={chatBodyRef} className="p-3 overflow-auto d-flex flex-column gap-2" style={{ height: 286, backgroundColor: '#F8F7F1' }}>
              {displayMessages.map((msg, idx) => (
                <div
                  key={msg.id || idx}
                  className={`p-2.5 rounded-3 small ${msg.sender === 'ai' ? 'bg-white border align-self-start' : 'text-white align-self-end'}`}
                  style={{
                    maxWidth: '88%',
                    whiteSpace: 'pre-line',
                    backgroundColor: msg.sender === 'user' ? 'var(--fm-primary)' : undefined,
                  }}
                >
                  {msg.text}
                  {msg.sender === 'ai' && (
                    <div className="mt-2 pt-1 border-top d-flex justify-content-between align-items-center gap-2">
                      <Badge pill className="fm-badge-fresh" style={{ fontSize: 10 }}>
                        <Leaf size={10} className="me-1" />{msg.tag || 'FarmMind AI'}
                      </Badge>
                      <Button variant="link" size="sm" className="p-0 text-decoration-none fw-semibold" style={{ fontSize: 11, color: 'var(--fm-primary)' }} onClick={() => speak(msg.text)}>
                        <Volume2 size={12} className="me-1" />{t('readAloud')}
                      </Button>
                    </div>
                  )}
                </div>
              ))}
              {sending && (
                <div className="p-2 rounded-3 small bg-white border align-self-start text-muted">
                  Thinking...
                </div>
              )}
            </Card.Body>
          )}

          <Card.Footer className="bg-white p-2 d-flex flex-column gap-1">
            {voiceErr && (
              <div className="text-danger px-2" style={{ fontSize: 11 }}>
                {voiceErr}
              </div>
            )}
            <div className="d-flex gap-2 w-100">
              <Button size="sm" variant={listening ? 'danger' : 'outline-secondary'} className="rounded-circle" onClick={handleVoice} aria-label="Voice input">
                <Mic size={15} />
              </Button>
              <Form.Control
                size="sm"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSend(input)}
                placeholder="Ask or tap mic to speak..."
              />
              <Button size="sm" className="btn-fm-primary" disabled={sending || !input.trim()} onClick={() => handleSend(input)} aria-label="Send">
                <Send size={15} />
              </Button>
            </div>
          </Card.Footer>
        </Card>
      ) : (
        <Button
          onClick={() => setIsOpen(true)}
          aria-label="Open FarmMind Assistant"
          className="rounded-circle shadow d-flex align-items-center justify-content-center border border-white border-2"
          style={{ width: 48, height: 48, backgroundColor: 'var(--fm-primary)', color: '#FFFFFF' }}
        >
          <Bot size={21} />
        </Button>
      )}
    </div>
  );
};

export default ChatbotFAB;
