'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { apiFetch, getToken, removeToken, getStoredUser, setToken, setStoredUser } from '@/lib/api';

interface Avatar {
  id: string;
  name: string;
  slug: string;
  bio: string;
  personaPrompt: string;
  toneProfile: string;
  allowedFeatures: string;
  voiceProfileId: string;
  imageProfileId: string;
  status: string;
}

interface Message {
  id: string;
  senderType: 'USER' | 'AVATAR';
  messageText: string;
  createdAt: string;
  audioPath?: string | null;
  modelName?: string | null;
}

interface Thread {
  id: string;
  avatarId: string;
  createdAt: string;
  updatedAt: string;
  avatar: Avatar;
  messages?: Message[];
}

interface MediaItem {
  id: string;
  mediaType: 'IMAGE' | 'VOICE';
  filePath: string;
  createdAt: string;
  job?: {
    inputPrompt: string;
    avatar: Avatar;
  };
}

interface SystemConfig {
  mockMode: boolean;
  ollamaUrl: string;
  ollamaModel: string;
  ttsUrl: string;
  imageUrl: string;
}

interface ModerationLog {
  id: string;
  eventType: string;
  inputContent: string;
  details: string;
  createdAt: string;
}

export default function Home() {
  // Auth & Onboarding States
  const [token, setTokenState] = useState<string | null>(() => getToken());
  const [user, setUser] = useState<{ id: string; email: string; ageVerified: boolean } | null>(() => getStoredUser());
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [authError, setAuthError] = useState('');

  // App Layout States
  const [activeTab, setActiveTab] = useState<'chat' | 'gallery' | 'admin'>('chat');
  const [avatars, setAvatars] = useState<Avatar[]>([]);
  const [threads, setThreads] = useState<Thread[]>([]);
  const [activeThread, setActiveThread] = useState<Thread | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [loading, setLoading] = useState(false);

  // Generation Drawer States
  const [imagePrompt, setImagePrompt] = useState('');
  const [negPrompt, setNegPrompt] = useState('low quality, blurry, disfigured, mutated');
  const [activeJobs, setActiveJobs] = useState<{ id: string; type: string; status: string; prompt: string; progress: number }[]>([]);

  // Gallery States
  const [mediaItems, setMediaItems] = useState<MediaItem[]>([]);

  // Admin Config States
  const [adminConfig, setAdminConfig] = useState<SystemConfig>({
    mockMode: true,
    ollamaUrl: 'http://localhost:11434',
    ollamaModel: 'llama3',
    ttsUrl: 'http://localhost:8000',
    imageUrl: 'http://localhost:7860',
  });
  const [modLogs, setModLogs] = useState<ModerationLog[]>([]);
  const [adminAvatars, setAdminAvatars] = useState<Avatar[]>([]);
  const [showAddAvatar, setShowAddAvatar] = useState(false);
  
  // New Avatar Form
  const [newAvatar, setNewAvatar] = useState({
    name: '',
    slug: '',
    bio: '',
    personaPrompt: '',
    toneProfile: '',
    voiceProfileId: 'emma',
    imageProfileId: 'fantasy-art',
  });

  const chatEndRef = useRef<HTMLDivElement>(null);

  // Voice Call States
  const [isVoiceCallActive, setIsVoiceCallActive] = useState(false);
  const [voiceCallStatus, setVoiceCallStatus] = useState<'idle' | 'listening' | 'thinking' | 'speaking' | 'muted'>('idle');
  const [voiceTranscript, setVoiceTranscript] = useState('');
  const [voiceResponseText, setVoiceResponseText] = useState('');
  const [voiceIsMuted, setVoiceIsMuted] = useState(false);

  const recognitionRef = useRef<unknown>(null);
  const voiceAudioRef = useRef<HTMLAudioElement | null>(null);

  // Data Fetching Functions (using useCallback to ensure stable references)
  const fetchMessages = useCallback(async (threadId: string) => {
    try {
      const data = await apiFetch(`/api/chat/threads/${threadId}`);
      setMessages(data);
    } catch (e) {
      console.error(e);
    }
  }, []);

  const selectThread = useCallback((thread: Thread) => {
    setActiveThread(thread);
    fetchMessages(thread.id);
    // Reset image prompt context to selected avatar name
    setImagePrompt(`High resolution portrait of ${thread.avatar.name}`);
  }, [fetchMessages]);

  const fetchThreads = useCallback(async () => {
    try {
      const data = await apiFetch('/api/chat/threads');
      setThreads(data);
      // Select first thread by default if none selected
      if (data.length > 0 && !activeThread) {
        selectThread(data[0]);
      }
    } catch (e) {
      console.error(e);
    }
  }, [activeThread, selectThread]);

  const fetchAvatars = useCallback(async () => {
    try {
      const data = await apiFetch('/api/avatars');
      setAvatars(data);
    } catch (e) {
      console.error(e);
    }
  }, []);

  const fetchGallery = useCallback(async () => {
    try {
      const data = await apiFetch('/api/gallery');
      setMediaItems(data);
    } catch (e) {
      console.error(e);
    }
  }, []);

  const fetchAdminData = useCallback(async () => {
    try {
      const config = await apiFetch('/api/admin/config');
      setAdminConfig(config);
      const avatars = await apiFetch('/api/admin/avatars');
      setAdminAvatars(avatars);
      const logs = await apiFetch('/api/admin/moderation');
      setModLogs(logs);
    } catch (e) {
      console.error(e);
    }
  }, []);

  // Fetch initial app data when logged in and age verified
  useEffect(() => {
    if (token && user?.ageVerified) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      fetchAvatars();
      fetchThreads();
    }
  }, [token, user, fetchAvatars, fetchThreads]);

  // Auto-scroll chat to bottom
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Polling active background jobs
  useEffect(() => {
    if (activeJobs.length === 0) return;

    const interval = setInterval(async () => {
      const updatedJobs = await Promise.all(
        activeJobs.map(async (job) => {
          if (job.status === 'COMPLETED' || job.status === 'FAILED') return job;
          try {
            const data = await apiFetch(`/api/jobs/${job.id}`);
            if (data.status === 'COMPLETED') {
              // Refresh threads to get generated audio path or gallery
              fetchThreads();
              if (activeThread) fetchMessages(activeThread.id);
              fetchGallery();
              return { ...job, status: 'COMPLETED', progress: 100 };
            }
            if (data.status === 'FAILED') {
              return { ...job, status: 'FAILED', progress: 100, error: data.errorMessage };
            }
            return { ...job, status: data.status, progress: data.status === 'PROCESSING' ? 50 : 15 };
          } catch {
            return { ...job, status: 'FAILED', error: 'Network error polling status' };
          }
        })
      );

      // Keep only unfinished jobs, or clear finished after 3 seconds
      setActiveJobs(updatedJobs);
    }, 2000);

    return () => clearInterval(interval);
  }, [activeJobs, activeThread, fetchThreads, fetchMessages, fetchGallery]);

  // Auth Operations
  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (!email || !password) {
      setAuthError('All fields are required');
      return;
    }

    try {
      const endpoint = authMode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const data = await apiFetch(endpoint, {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });

      setToken(data.token);
      setStoredUser(data.user);
      setTokenState(data.token);
      setUser(data.user);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Authentication failed';
      setAuthError(errorMessage);
    }
  };

  const handleConsent = async () => {
    if (!consentAccepted) {
      setAuthError('You must read and accept the terms to proceed.');
      return;
    }

    try {
      const data = await apiFetch('/api/auth/consent', {
        method: 'POST',
        body: JSON.stringify({ policyVersion: '1.0.0' }),
      });

      if (data.success && user) {
        const updatedUser = { ...user, ageVerified: true };
        setStoredUser(updatedUser);
        setUser(updatedUser);
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Verification failed';
      setAuthError(errorMessage);
    }
  };

  const handleLogout = () => {
    removeToken();
    setTokenState(null);
    setUser(null);
    setActiveThread(null);
    setMessages([]);
    setThreads([]);
    setAvatars([]);
  };

  // Chat Operations
  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || !activeThread || loading) return;

    const messageText = chatInput.trim();
    setChatInput('');
    setLoading(true);

    // Optimistically update UI with user message
    const tempUserMsg: Message = {
      id: 'temp-user',
      senderType: 'USER',
      messageText,
      createdAt: new Date().toISOString(),
    };
    const tempAiMsg: Message = {
      id: 'temp-ai',
      senderType: 'AVATAR',
      messageText: 'Thinking...',
      createdAt: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, tempUserMsg, tempAiMsg]);

    try {
      const data = await apiFetch(`/api/chat/threads/${activeThread.id}`, {
        method: 'POST',
        body: JSON.stringify({ messageText }),
      });

      // Replace optimistic messages with actual database ones
      setMessages((prev) =>
        prev.filter((m) => m.id !== 'temp-user' && m.id !== 'temp-ai').concat([
          data.userMessage,
          data.avatarMessage,
        ])
      );
      
      // Update thread order/preview text
      fetchThreads();
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Unknown error';
      setMessages((prev) =>
        prev.filter((m) => m.id !== 'temp-ai').map((m) =>
          m.id === 'temp-user' ? { ...m, messageText: `${m.messageText} (Failed: ${errMsg})` } : m
        )
      );
    } finally {
      setLoading(false);
    }
  };

  const handleStartChat = async (avatarId: string) => {
    try {
      const data = await apiFetch('/api/chat/threads', {
        method: 'POST',
        body: JSON.stringify({ avatarId }),
      });
      fetchThreads();
      selectThread(data);
    } catch (e) {
      console.error(e);
    }
  };

  // Generation Triggers
  const triggerTextToSpeech = async (msgId: string, text: string) => {
    if (!activeThread) return;
    try {
      const data = await apiFetch('/api/voice/generate', {
        method: 'POST',
        body: JSON.stringify({ text, avatarId: activeThread.avatarId }),
      });

      setActiveJobs((prev) => [
        ...prev,
        {
          id: data.id,
          type: 'VOICE',
          status: data.status,
          prompt: text.substring(0, 30) + '...',
          progress: 15,
        },
      ]);
    } catch (e) {
      const errMsg = e instanceof Error ? e.message : 'Unknown error';
      alert(`TTS Job creation failed: ${errMsg}`);
    }
  };

  const triggerImageGeneration = async () => {
    if (!activeThread || !imagePrompt.trim()) return;
    const prompt = imagePrompt.trim();
    try {
      const data = await apiFetch('/api/image/generate', {
        method: 'POST',
        body: JSON.stringify({
          prompt,
          avatarId: activeThread.avatarId,
          negativePrompt: negPrompt,
        }),
      });

      setActiveJobs((prev) => [
        ...prev,
        {
          id: data.id,
          type: 'IMAGE',
          status: data.status,
          prompt: prompt,
          progress: 15,
        },
      ]);
      setImagePrompt('');
    } catch (e) {
      const errMsg = e instanceof Error ? e.message : 'Unknown error';
      alert(`Image Job creation failed: ${errMsg}`);
    }
  };

  // Browser Speak (Mock fallback TTS)
  const speakBrowserSpeech = (text: string, voiceId: string) => {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;

    // Stop current speaking
    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    
    // Choose appropriate default speech synthesis voice
    const voices = window.speechSynthesis.getVoices();
    let selectedVoice = null;

    if (voiceId === 'james') {
      selectedVoice = voices.find((v) => v.name.toLowerCase().includes('male') || v.name.toLowerCase().includes('david'));
    } else {
      selectedVoice = voices.find((v) => v.name.toLowerCase().includes('female') || v.name.toLowerCase().includes('zira') || v.name.toLowerCase().includes('google'));
    }

    if (selectedVoice) {
      utterance.voice = selectedVoice;
    }
    
    // Pitch/rate settings based on avatar profile
    if (voiceId === 'sora') {
      utterance.rate = 1.15;
      utterance.pitch = 1.1;
    } else if (voiceId === 'emma') {
      utterance.pitch = 0.95;
      utterance.rate = 0.9;
    } else {
      utterance.pitch = 1.0;
      utterance.rate = 1.0;
    }

    window.speechSynthesis.speak(utterance);
  };

  // Voice Call Helpers & Refs
  const sendVoiceMessageRef = useRef<((text: string) => Promise<void>) | null>(null);
  const startSpeechRecognitionRef = useRef<(() => void) | null>(null);

  const speakBrowserSpeechWithCallback = (text: string, voiceId: string, onEnd: () => void) => {
    if (typeof window === 'undefined' || !window.speechSynthesis) {
      onEnd();
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    const voices = window.speechSynthesis.getVoices();
    let selectedVoice = null;

    if (voiceId === 'james') {
      selectedVoice = voices.find((v) => v.name.toLowerCase().includes('male') || v.name.toLowerCase().includes('david'));
    } else {
      selectedVoice = voices.find((v) => v.name.toLowerCase().includes('female') || v.name.toLowerCase().includes('zira') || v.name.toLowerCase().includes('google'));
    }

    if (selectedVoice) {
      utterance.voice = selectedVoice;
    }
    
    if (voiceId === 'sora') {
      utterance.rate = 1.15;
      utterance.pitch = 1.1;
    } else if (voiceId === 'emma') {
      utterance.pitch = 0.95;
      utterance.rate = 0.9;
    } else {
      utterance.pitch = 1.0;
      utterance.rate = 1.0;
    }

    utterance.onend = () => {
      onEnd();
    };
    utterance.onerror = () => {
      onEnd();
    };

    window.speechSynthesis.speak(utterance);
  };

  const playAudioWithCallback = (path: string, onEnd: () => void) => {
    if (voiceAudioRef.current) {
      voiceAudioRef.current.pause();
      voiceAudioRef.current = null;
    }
    const audio = new Audio(path);
    voiceAudioRef.current = audio;
    audio.onended = () => {
      onEnd();
    };
    audio.onerror = () => {
      console.error("Audio playback error for path:", path);
      onEnd();
    };
    audio.play().catch((err) => {
      console.error("Audio play failed:", err);
      onEnd();
    });
  };

  const startSpeechRecognition = useCallback(() => {
    if (typeof window === 'undefined') return;
    
    interface SpeechRecognitionResult {
      isFinal: boolean;
      [key: number]: { transcript: string };
    }
    
    interface SpeechRecognitionEvent {
      resultIndex: number;
      results: {
        length: number;
        [key: number]: SpeechRecognitionResult;
      };
    }
    
    interface SpeechRecognitionErrorEvent {
      error: string;
    }

    interface SpeechRecognitionInstance {
      continuous: boolean;
      interimResults: boolean;
      lang: string;
      onstart: () => void;
      onresult: (event: SpeechRecognitionEvent) => void;
      onerror: (event: SpeechRecognitionErrorEvent) => void;
      onend: () => void;
      start: () => void;
      stop: () => void;
    }

    const SpeechRecognition = (
      (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionInstance }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionInstance }).webkitSpeechRecognition
    );

    if (!SpeechRecognition) {
      alert("Speech recognition is not supported in this browser. Please use Chrome, Edge, or Safari.");
      return;
    }

    if (recognitionRef.current) {
      try {
        (recognitionRef.current as SpeechRecognitionInstance).stop();
      } catch (e) {
        console.error(e);
      }
    }

    const rec = new SpeechRecognition();
    rec.continuous = false;
    rec.interimResults = true;
    rec.lang = 'en-US';

    rec.onstart = () => {
      setVoiceCallStatus('listening');
      setVoiceTranscript('');
    };

    rec.onresult = (event: SpeechRecognitionEvent) => {
      let interim = '';
      let finalSpeech = '';
      for (let i = event.resultIndex; i < event.results.length; ++i) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalSpeech = transcript;
        } else {
          interim += transcript;
        }
      }
      
      if (finalSpeech) {
        setVoiceTranscript(finalSpeech);
        rec.stop();
        if (sendVoiceMessageRef.current) {
          sendVoiceMessageRef.current(finalSpeech);
        }
      } else if (interim) {
        setVoiceTranscript(interim);
      }
    };

    rec.onerror = (event: SpeechRecognitionErrorEvent) => {
      console.error("Speech recognition error:", event.error);
      if (event.error === 'no-speech') {
        try {
          rec.start();
        } catch {
          // ignore
        }
      } else {
        setVoiceCallStatus('idle');
      }
    };

    recognitionRef.current = rec;
    try {
      rec.start();
    } catch (e) {
      console.error("Start speech recognition failed:", e);
    }
  }, []);

  const sendVoiceMessage = useCallback(async (text: string) => {
    if (!activeThread) return;
    setVoiceCallStatus('thinking');
    setVoiceResponseText('Thinking...');
    
    try {
      const data = await apiFetch(`/api/chat/threads/${activeThread.id}`, {
        method: 'POST',
        body: JSON.stringify({ messageText: text }),
      });

      setMessages((prev) =>
        prev.filter((m) => m.id !== 'temp-user' && m.id !== 'temp-ai').concat([
          data.userMessage,
          data.avatarMessage,
        ])
      );
      fetchThreads();

      const aiText = data.avatarMessage.messageText;
      setVoiceResponseText(aiText);

      if (adminConfig.mockMode) {
        setVoiceCallStatus('speaking');
        speakBrowserSpeechWithCallback(aiText, activeThread.avatar.voiceProfileId, () => {
          setVoiceCallStatus('listening');
          if (startSpeechRecognitionRef.current) {
            startSpeechRecognitionRef.current();
          }
        });
      } else {
        const voiceData = await apiFetch('/api/voice/generate', {
          method: 'POST',
          body: JSON.stringify({ text: aiText, avatarId: activeThread.avatarId }),
        });
        
        const jobId = voiceData.id;
        let completed = false;
        for (let i = 0; i < 30; i++) {
          await new Promise((resolve) => setTimeout(resolve, 500));
          const jobData = await apiFetch(`/api/jobs/${jobId}`);
          if (jobData.status === 'COMPLETED') {
            completed = true;
            break;
          }
          if (jobData.status === 'FAILED') {
            throw new Error(jobData.errorMessage || "Audio generation failed");
          }
        }
        
        if (!completed) throw new Error("Audio generation timed out");
        
        const audioPath = `/generated/voice/${jobId}.wav`;
        setVoiceCallStatus('speaking');
        playAudioWithCallback(audioPath, () => {
          setVoiceCallStatus('listening');
          if (startSpeechRecognitionRef.current) {
            startSpeechRecognitionRef.current();
          }
        });
      }
    } catch (err) {
      console.error(err);
      setVoiceResponseText("Error during connection. Retrying...");
      setTimeout(() => {
        setVoiceCallStatus('listening');
        if (startSpeechRecognitionRef.current) {
          startSpeechRecognitionRef.current();
        }
      }, 3000);
    }
  }, [activeThread, adminConfig.mockMode, fetchThreads]);

  useEffect(() => {
    sendVoiceMessageRef.current = sendVoiceMessage;
    startSpeechRecognitionRef.current = startSpeechRecognition;
  }, [sendVoiceMessage, startSpeechRecognition]);

  const startVoiceCall = () => {
    setIsVoiceCallActive(true);
    setVoiceCallStatus('listening');
    setVoiceTranscript('');
    setVoiceResponseText('Connected. Speak now.');
    setVoiceIsMuted(false);
    
    setTimeout(() => {
      startSpeechRecognition();
    }, 500);
  };

  const endVoiceCall = () => {
    setIsVoiceCallActive(false);
    setVoiceCallStatus('idle');
    
    if (recognitionRef.current) {
      try {
        (recognitionRef.current as { stop: () => void }).stop();
      } catch (e) {
        console.error(e);
      }
      recognitionRef.current = null;
    }

    if (voiceAudioRef.current) {
      voiceAudioRef.current.pause();
      voiceAudioRef.current = null;
    }

    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
  };

  const toggleVoiceMute = () => {
    if (voiceIsMuted) {
      setVoiceIsMuted(false);
      startSpeechRecognition();
    } else {
      setVoiceIsMuted(true);
      setVoiceCallStatus('muted');
      if (recognitionRef.current) {
        try {
          (recognitionRef.current as { stop: () => void }).stop();
        } catch (e) {
          console.error(e);
        }
      }
    }
  };

  // Admin Config updates
  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/config', {
        method: 'POST',
        body: JSON.stringify(adminConfig),
      });
      alert('System configuration updated successfully!');
      fetchAdminData();
    } catch (e) {
      const errMsg = e instanceof Error ? e.message : 'Unknown error';
      alert(`Failed to save config: ${errMsg}`);
    }
  };

  const handleAddAvatar = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/avatars', {
        method: 'POST',
        body: JSON.stringify(newAvatar),
      });
      alert('New avatar created!');
      setShowAddAvatar(false);
      setNewAvatar({
        name: '',
        slug: '',
        bio: '',
        personaPrompt: '',
        toneProfile: '',
        voiceProfileId: 'emma',
        imageProfileId: 'fantasy-art',
      });
      fetchAdminData();
      fetchAvatars();
    } catch (e) {
      const errMsg = e instanceof Error ? e.message : 'Unknown error';
      alert(`Failed to create avatar: ${errMsg}`);
    }
  };

  const handleUpdateAvatarStatus = async (avatarId: string, status: string) => {
    try {
      await apiFetch(`/api/admin/avatars/${avatarId}`, {
        method: 'PUT',
        body: JSON.stringify({ status }),
      });
      fetchAdminData();
      fetchAvatars();
    } catch (e) {
      const errMsg = e instanceof Error ? e.message : 'Unknown error';
      alert(errMsg);
    }
  };

  // Custom styling elements based on active avatar
  const getAvatarThemeColor = (slug: string) => {
    if (slug === 'elara') return '#a855f7'; // Purple
    if (slug === 'kaelen') return '#10b981'; // Emerald
    if (slug === 'sora') return '#ec4899'; // Pink
    return '#6366f1';
  };

  // Views switcher
  useEffect(() => {
    if (activeTab === 'gallery') {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      fetchGallery();
    } else if (activeTab === 'admin') {
      fetchAdminData();
    }
  }, [activeTab, fetchGallery, fetchAdminData]);

  // RENDER FLOWS
  // 1. Logged Out view: Auth Form & Age Consent Overlay
  if (!token || !user) {
    return (
      <div style={styles.authContainer}>
        <div className="glass-panel" style={styles.authCard}>
          <div className="logo" style={{ fontSize: '32px', marginBottom: '20px', justifyContent: 'center' }}>
            🔮 AURA
          </div>
          <p style={styles.authSubTitle}>Local-First Private Companion App</p>

          <form onSubmit={handleAuth} style={{ width: '100%' }}>
            <div className="form-group">
              <label>Email Address</label>
              <input
                type="email"
                className="form-input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@domain.local"
                required
              />
            </div>

            <div className="form-group">
              <label>Password</label>
              <input
                type="password"
                className="form-input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min. 6 characters"
                required
              />
            </div>

            {authError && <div style={styles.errorAlert}>{authError}</div>}

            <button type="submit" className="btn btn-primary" style={{ width: '100%', marginTop: '10px' }}>
              {authMode === 'login' ? 'Sign In' : 'Create Account'}
            </button>
          </form>

          <div style={styles.authToggle}>
            {authMode === 'login' ? (
              <span>New to Aura? <a onClick={() => setAuthMode('register')} style={styles.authLink}>Register here</a></span>
            ) : (
              <span>Already have an account? <a onClick={() => setAuthMode('login')} style={styles.authLink}>Login here</a></span>
            )}
          </div>
        </div>
      </div>
    );
  }

  // 2. Verified Logged In but age gate / consent not accepted
  if (!user.ageVerified) {
    return (
      <div style={styles.authContainer}>
        <div className="glass-panel" style={styles.consentCard}>
          <h2 style={{ fontSize: '24px', marginBottom: '16px', color: '#ff4b91', textAlign: 'center' }}>
            🔞 18+ Age Gate &amp; Content Agreement
          </h2>

          <div style={styles.consentScrollable}>
            <h4 style={{ marginBottom: '8px' }}>Privacy &amp; Local Ownership</h4>
            <p style={styles.consentText}>
              Aura is a local-first application designed for secure personal environments. Generated logs, messages, and output assets are saved locally on your device. Aura connects only to the endpoints configured on your dashboard.
            </p>

            <h4 style={{ margin: '14px 0 8px' }}>Fictional Avatar Disclaimer</h4>
            <p style={styles.consentText}>
              All conversation partners and avatars in this application are entirely fictional. Their images, personalities, voice clones, and actions are procedurally generated by machine-learning engines. They do not represent real individuals.
            </p>

            <h4 style={{ margin: '14px 0 8px' }}>Prohibited Likeness Workflows</h4>
            <p style={styles.consentText}>
              You explicitly agree not to use the chat prompts or image generation engines to recreate real-world public figures, celebrities, or minor-coded likenesses. Prompt safety audits are strictly enforced and logged in the database audit log.
            </p>
          </div>

          <div style={{ margin: '20px 0', display: 'flex', alignItems: 'center', gap: '10px' }}>
            <input
              type="checkbox"
              id="accept-terms"
              checked={consentAccepted}
              onChange={(e) => setConsentAccepted(e.target.checked)}
              style={{ width: '20px', height: '20px', cursor: 'pointer' }}
            />
            <label htmlFor="accept-terms" style={{ fontSize: '14px', cursor: 'pointer', color: '#f8fafc' }}>
              I affirm that I am 18 years of age or older, and agree to the fictional positioning and safety conditions.
            </label>
          </div>

          {authError && <div style={styles.errorAlert}>{authError}</div>}

          <button
            onClick={handleConsent}
            className="btn btn-primary"
            style={{ width: '100%', background: 'linear-gradient(135deg, #ff4b91, #a855f7)' }}
          >
            Agree &amp; Unlock Features
          </button>
        </div>
      </div>
    );
  }

  // 3. Main Dashboard UI
  return (
    <div style={styles.mainLayout}>
      {/* App Header */}
      <header className="app-header">
        <div className="logo" onClick={() => setActiveTab('chat')} style={{ cursor: 'pointer' }}>
          🔮 AURA
        </div>
        <nav className="nav-links">
          <button
            onClick={() => setActiveTab('chat')}
            className={`nav-link ${activeTab === 'chat' ? 'active' : ''}`}
            style={styles.navBtn}
          >
            Chats
          </button>
          <button
            onClick={() => setActiveTab('gallery')}
            className={`nav-link ${activeTab === 'gallery' ? 'active' : ''}`}
            style={styles.navBtn}
          >
            Gallery
          </button>
          <button
            onClick={() => setActiveTab('admin')}
            className={`nav-link ${activeTab === 'admin' ? 'active' : ''}`}
            style={styles.navBtn}
          >
            Console
          </button>
          <span style={styles.userBadge}>{user.email}</span>
          <button onClick={handleLogout} className="btn btn-secondary" style={{ padding: '6px 12px', fontSize: '13px' }}>
            Sign Out
          </button>
        </nav>
      </header>

      {/* Main Workspace Body */}
      <div style={styles.appBody}>
        {/* Tab 1: Interactive Chat Space */}
        {activeTab === 'chat' && (
          <div style={styles.chatTabContainer}>
            {/* Left Column: Thread Lists & New Avatars */}
            <div style={styles.sidebarColumn}>
              <h3 style={{ fontSize: '14px', textTransform: 'uppercase', letterSpacing: '1px', color: '#94a3b8', margin: '0 0 10px 10px' }}>
                Chat Threads
              </h3>
              <div style={styles.threadsList}>
                {threads.length === 0 ? (
                  <p style={{ padding: '20px', color: '#64748b', fontSize: '14px', textAlign: 'center' }}>No active chats. Start one below!</p>
                ) : (
                  threads.map((t) => (
                    <div
                      key={t.id}
                      onClick={() => selectThread(t)}
                      style={{
                        ...styles.threadItem,
                        borderLeftColor: getAvatarThemeColor(t.avatar.slug),
                        background: activeThread?.id === t.id ? 'rgba(168, 85, 247, 0.15)' : 'rgba(30, 24, 54, 0.3)',
                        borderColor: activeThread?.id === t.id ? 'var(--accent-purple)' : 'transparent',
                      }}
                    >
                      <div style={{ fontWeight: 'bold', fontSize: '15px' }}>{t.avatar.name}</div>
                      <div style={{ fontSize: '12px', color: '#64748b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginTop: '4px' }}>
                        {t.messages && t.messages.length > 0 ? t.messages[0].messageText : 'No messages yet'}
                      </div>
                    </div>
                  ))
                )}
              </div>

              <h3 style={{ fontSize: '14px', textTransform: 'uppercase', letterSpacing: '1px', color: '#94a3b8', margin: '20px 0 10px 10px' }}>
                Discover Companions
              </h3>
              <div style={styles.avatarBrowsingList}>
                {avatars.map((av) => (
                  <div key={av.id} className="glass-card" style={styles.avatarMiniCard}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <h4 style={{ fontSize: '16px', color: getAvatarThemeColor(av.slug) }}>{av.name}</h4>
                      <span className="badge badge-purple" style={{ fontSize: '10px' }}>{av.voiceProfileId}</span>
                    </div>
                    <p style={{ fontSize: '12px', color: '#94a3b8', margin: '8px 0 12px', lineHeight: '1.4' }}>
                      {av.bio}
                    </p>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button
                        onClick={() => handleStartChat(av.id)}
                        className="btn btn-primary"
                        style={{ padding: '6px 12px', fontSize: '12px', flex: 1 }}
                      >
                        Chat
                      </button>
                      <button
                        onClick={() => speakBrowserSpeech(`Hello, I am ${av.name}. Welcome to my space.`, av.voiceProfileId)}
                        className="btn btn-secondary"
                        style={{ padding: '6px 10px', fontSize: '12px' }}
                      >
                        🔊 Sample
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Center Column: Chat Messages */}
            <div style={styles.messagesColumn}>
              {activeThread ? (
                <>
                  <div style={styles.chatHeader}>
                    <div>
                      <h2 style={{ fontSize: '18px' }}>{activeThread.avatar.name}</h2>
                      <span style={{ fontSize: '12px', color: '#94a3b8' }}>{activeThread.avatar.toneProfile}</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <span className="badge badge-cyan" style={{ margin: 0 }}>
                        Image Preset: {activeThread.avatar.imageProfileId}
                      </span>
                      <button
                        onClick={startVoiceCall}
                        className="btn btn-primary"
                        style={{
                          padding: '6px 12px',
                          fontSize: '13px',
                          background: 'linear-gradient(135deg, #10b981, #059669)',
                          border: 'none',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                        }}
                      >
                        📞 Voice Call
                      </button>
                    </div>
                  </div>

                  <div style={styles.messageFeed}>
                    {messages.length === 0 ? (
                      <div style={styles.emptyFeedPlaceholder}>
                        <div style={{ fontSize: '40px' }}>🔮</div>
                        <p style={{ marginTop: '10px', color: '#94a3b8' }}>Start the conversation with {activeThread.avatar.name}!</p>
                      </div>
                    ) : (
                      messages.map((msg) => (
                        <div
                          key={msg.id}
                          style={{
                            ...styles.messageWrapper,
                            justifyContent: msg.senderType === 'USER' ? 'flex-end' : 'flex-start',
                          }}
                        >
                          <div
                            style={{
                              ...styles.messageBubble,
                              background: msg.senderType === 'USER' ? 'rgba(99, 102, 241, 0.4)' : 'rgba(30, 24, 54, 0.65)',
                              borderColor: msg.senderType === 'USER' ? 'var(--accent-indigo)' : 'var(--glass-border)',
                              borderBottomRightRadius: msg.senderType === 'USER' ? '2px' : '16px',
                              borderBottomLeftRadius: msg.senderType === 'AVATAR' ? '2px' : '16px',
                            }}
                          >
                            <div style={styles.messageText}>{msg.messageText}</div>

                            {/* Render details for AI responses */}
                            {msg.senderType === 'AVATAR' && (
                              <div style={styles.aiBubbleActions}>
                                <div style={{ fontSize: '11px', color: '#64748b' }}>
                                  Generated by {msg.modelName || 'Inference'}
                                </div>
                                <div style={{ display: 'flex', gap: '8px', marginTop: '6px' }}>
                                  {msg.audioPath ? (
                                    <button
                                      onClick={() => {
                                        const audio = new Audio(msg.audioPath!);
                                        audio.play();
                                      }}
                                      className="btn btn-secondary"
                                      style={styles.bubbleActionBtn}
                                    >
                                      ▶️ Replay Audio
                                    </button>
                                  ) : (
                                    <button
                                      onClick={() => {
                                        if (adminConfig.mockMode) {
                                          speakBrowserSpeech(msg.messageText, activeThread.avatar.voiceProfileId);
                                          // Still create job log for consistency
                                          triggerTextToSpeech(msg.id, msg.messageText);
                                        } else {
                                          triggerTextToSpeech(msg.id, msg.messageText);
                                        }
                                      }}
                                      className="btn btn-secondary"
                                      style={styles.bubbleActionBtn}
                                    >
                                      🎙️ Speak Reply
                                    </button>
                                  )}
                                  <a href={msg.audioPath || undefined} download className="btn btn-secondary" style={styles.bubbleActionBtn} target="_blank">
                                    ⬇️ Download
                                  </a>
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                    <div ref={chatEndRef} />
                  </div>

                  <form onSubmit={handleSendMessage} style={styles.chatInputForm}>
                    <input
                      type="text"
                      className="form-input"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder={`Send message to ${activeThread.avatar.name}...`}
                      style={{ flex: 1, borderRadius: '8px 0 0 8px' }}
                      disabled={loading}
                    />
                    <button type="submit" className="btn btn-primary" style={{ borderRadius: '0 8px 8px 0' }} disabled={loading}>
                      {loading ? '...' : 'Send'}
                    </button>
                  </form>
                </>
              ) : (
                <div style={styles.emptyFeedPlaceholder}>
                  <h2>Select a thread or companion avatar to start chatting</h2>
                </div>
              )}
            </div>

            {/* Right Column: Generation Panel & Active Jobs */}
            <div style={styles.generationColumn}>
              <h3 style={{ fontSize: '14px', textTransform: 'uppercase', letterSpacing: '1px', color: '#94a3b8', marginBottom: '14px' }}>
                AI Media Generation
              </h3>

              {activeThread ? (
                <div className="glass-panel" style={{ padding: '16px', marginBottom: '20px' }}>
                  <h4 style={{ fontSize: '15px', color: '#ff4b91', marginBottom: '10px' }}>🎨 Generate Image</h4>
                  <p style={{ fontSize: '12px', color: '#94a3b8', marginBottom: '12px' }}>
                    Generate a styled picture of {activeThread.avatar.name} in their preset format.
                  </p>

                  <div className="form-group">
                    <label style={{ fontSize: '11px' }}>Image Prompt Context</label>
                    <textarea
                      className="form-input"
                      style={{ resize: 'vertical', minHeight: '60px', fontSize: '14px' }}
                      value={imagePrompt}
                      onChange={(e) => setImagePrompt(e.target.value)}
                      placeholder="e.g. In an futuristic cockpit, smiling..."
                    />
                  </div>

                  <div className="form-group">
                    <label style={{ fontSize: '11px' }}>Negative Prompt (Anti-features)</label>
                    <input
                      type="text"
                      className="form-input"
                      style={{ fontSize: '12px', padding: '8px' }}
                      value={negPrompt}
                      onChange={(e) => setNegPrompt(e.target.value)}
                    />
                  </div>

                  <button onClick={triggerImageGeneration} className="btn btn-primary" style={{ width: '100%', fontSize: '13px' }}>
                    ⚡ Queue Image Job
                  </button>
                </div>
              ) : (
                <p style={{ fontSize: '13px', color: '#64748b', marginBottom: '20px' }}>Select chat to generate media.</p>
              )}

              <h3 style={{ fontSize: '14px', textTransform: 'uppercase', letterSpacing: '1px', color: '#94a3b8', marginBottom: '10px' }}>
                Job Queue Logs
              </h3>
              <div style={styles.jobsList}>
                {activeJobs.length === 0 ? (
                  <p style={{ fontSize: '12px', color: '#64748b', padding: '10px', textAlign: 'center' }}>No active generation jobs.</p>
                ) : (
                  activeJobs.map((j) => (
                    <div key={j.id} style={styles.jobItem}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px' }}>
                        <span style={{ fontWeight: 'bold', color: j.type === 'IMAGE' ? '#ec4899' : '#06b6d4' }}>
                          [{j.type}]
                        </span>
                        <span style={{ color: j.status === 'COMPLETED' ? '#10b981' : j.status === 'FAILED' ? '#f43f5e' : '#f59e0b' }}>
                          {j.status}
                        </span>
                      </div>
                      <div style={{ fontSize: '11px', color: '#94a3b8', margin: '4px 0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {j.prompt}
                      </div>
                      <div style={styles.jobProgressBarContainer}>
                        <div
                          style={{
                            ...styles.jobProgressBar,
                            width: `${j.progress}%`,
                            background: j.status === 'FAILED' ? '#f43f5e' : 'var(--accent-purple)',
                          }}
                        />
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: Gallery of Saved Media */}
        {activeTab === 'gallery' && (
          <div style={{ padding: '20px', width: '100%' }}>
            <h2 style={{ marginBottom: '16px' }}>🎨 Generated Media Gallery</h2>
            <p style={{ color: '#94a3b8', marginBottom: '24px' }}>
              View and download your generated audio recordings and avatar illustrations.
            </p>

            <button onClick={fetchGallery} className="btn btn-secondary" style={{ marginBottom: '20px' }}>
              🔄 Refresh Gallery
            </button>

            {mediaItems.length === 0 ? (
              <div style={{ ...styles.emptyFeedPlaceholder, padding: '60px' }}>
                <h3>No generated media found. Chat with companions to create images and audios!</h3>
              </div>
            ) : (
              <div className="grid-container">
                {mediaItems.map((item) => (
                  <div key={item.id} className="glass-card" style={styles.galleryCard}>
                    {item.mediaType === 'IMAGE' ? (
                      <div style={styles.galleryImageContainer}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={item.filePath} alt="Generated Asset" style={styles.galleryImg} />
                      </div>
                    ) : (
                      <div style={styles.galleryAudioContainer}>
                        <div style={{ fontSize: '40px' }}>🎙️</div>
                        <audio src={item.filePath} controls style={{ width: '100%', marginTop: '10px' }} />
                      </div>
                    )}
                    <div style={{ marginTop: '12px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span className="badge badge-pink">{item.mediaType}</span>
                        <span style={{ fontSize: '11px', color: '#64748b' }}>
                          {new Date(item.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                      <p style={{ fontSize: '13px', margin: '10px 0', color: '#e2e8f0', lineClamp: 2 }}>
                        {item.job?.inputPrompt || 'Synthesized dialogue audio clip'}
                      </p>
                      <a href={item.filePath} download className="btn btn-outline" style={{ width: '100%', fontSize: '12px', padding: '6px' }} target="_blank">
                        Download File
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Admin Console */}
        {activeTab === 'admin' && (
          <div style={styles.adminTabContainer}>
            <div style={styles.adminLeft}>
              <h2 style={{ marginBottom: '16px' }}>⚙️ System Settings</h2>
              <form onSubmit={handleSaveConfig} className="glass-panel" style={{ padding: '24px', marginBottom: '24px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '20px' }}>
                  <input
                    type="checkbox"
                    id="mock-mode-toggle"
                    checked={adminConfig.mockMode}
                    onChange={(e) => setAdminConfig({ ...adminConfig, mockMode: e.target.checked })}
                    style={{ width: '20px', height: '20px', cursor: 'pointer' }}
                  />
                  <label htmlFor="mock-mode-toggle" style={{ fontWeight: 'bold', fontSize: '15px', cursor: 'pointer' }}>
                    Enable MOCK MODE (Zero-setup Offline fallback)
                  </label>
                </div>

                <div className="form-group">
                  <label>Ollama Endpoint URL</label>
                  <input
                    type="text"
                    className="form-input"
                    value={adminConfig.ollamaUrl}
                    onChange={(e) => setAdminConfig({ ...adminConfig, ollamaUrl: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label>Ollama Model Name</label>
                  <input
                    type="text"
                    className="form-input"
                    value={adminConfig.ollamaModel}
                    onChange={(e) => setAdminConfig({ ...adminConfig, ollamaModel: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label>TTS (Kokoro/Chatterbox) API URL</label>
                  <input
                    type="text"
                    className="form-input"
                    value={adminConfig.ttsUrl}
                    onChange={(e) => setAdminConfig({ ...adminConfig, ttsUrl: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label>Image (SDXL/Forge) API URL</label>
                  <input
                    type="text"
                    className="form-input"
                    value={adminConfig.imageUrl}
                    onChange={(e) => setAdminConfig({ ...adminConfig, imageUrl: e.target.value })}
                  />
                </div>

                <button type="submit" className="btn btn-primary">
                  Save Configurations
                </button>
              </form>

              <h2 style={{ marginBottom: '16px' }}>👥 Avatar Configuration Manager</h2>
              <button
                onClick={() => setShowAddAvatar(!showAddAvatar)}
                className="btn btn-secondary"
                style={{ marginBottom: '16px' }}
              >
                {showAddAvatar ? 'Close Creator' : '➕ Create Custom Avatar'}
              </button>

              {showAddAvatar && (
                <form onSubmit={handleAddAvatar} className="glass-panel" style={{ padding: '20px', marginBottom: '20px' }}>
                  <div className="grid-container" style={{ gap: '14px', gridTemplateColumns: '1fr 1fr' }}>
                    <div className="form-group">
                      <label>Avatar Name</label>
                      <input
                        type="text"
                        className="form-input"
                        value={newAvatar.name}
                        onChange={(e) => setNewAvatar({ ...newAvatar, name: e.target.value })}
                        required
                      />
                    </div>
                    <div className="form-group">
                      <label>Slug Identifier (Unique)</label>
                      <input
                        type="text"
                        className="form-input"
                        value={newAvatar.slug}
                        onChange={(e) => setNewAvatar({ ...newAvatar, slug: e.target.value })}
                        placeholder="e.g. my-companion"
                        required
                      />
                    </div>
                  </div>

                  <div className="form-group">
                    <label>Biography Description</label>
                    <input
                      type="text"
                      className="form-input"
                      value={newAvatar.bio}
                      onChange={(e) => setNewAvatar({ ...newAvatar, bio: e.target.value })}
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label>Persona System Prompt (Orchestrator details)</label>
                    <textarea
                      className="form-input"
                      value={newAvatar.personaPrompt}
                      onChange={(e) => setNewAvatar({ ...newAvatar, personaPrompt: e.target.value })}
                      style={{ minHeight: '80px', resize: 'vertical' }}
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label>Tone/Personality Profile</label>
                    <input
                      type="text"
                      className="form-input"
                      value={newAvatar.toneProfile}
                      onChange={(e) => setNewAvatar({ ...newAvatar, toneProfile: e.target.value })}
                      placeholder="e.g. Seductive, sassy, quiet"
                    />
                  </div>

                  <div className="grid-container" style={{ gap: '14px', gridTemplateColumns: '1fr 1fr' }}>
                    <div className="form-group">
                      <label>Voice profile (TTS ID)</label>
                      <select
                        className="form-input"
                        value={newAvatar.voiceProfileId}
                        onChange={(e) => setNewAvatar({ ...newAvatar, voiceProfileId: e.target.value })}
                      >
                        <option value="emma">Emma (Default Female)</option>
                        <option value="james">James (Default Male)</option>
                        <option value="sora">Sora (Energetic)</option>
                      </select>
                    </div>
                    <div className="form-group">
                      <label>Image Style Preset</label>
                      <select
                        className="form-input"
                        value={newAvatar.imageProfileId}
                        onChange={(e) => setNewAvatar({ ...newAvatar, imageProfileId: e.target.value })}
                      >
                        <option value="fantasy-art">Fantasy Art</option>
                        <option value="cinematic">Cinematic</option>
                        <option value="anime">Anime Graphic</option>
                      </select>
                    </div>
                  </div>

                  <button type="submit" className="btn btn-primary" style={{ width: '100%' }}>
                    Add Avatar
                  </button>
                </form>
              )}

              <div style={styles.adminAvatarsList}>
                {adminAvatars.map((av) => (
                  <div key={av.id} className="glass-card" style={styles.adminAvatarItem}>
                    <div>
                      <h4 style={{ color: getAvatarThemeColor(av.slug) }}>{av.name}</h4>
                      <div style={{ fontSize: '11px', color: '#64748b', marginTop: '4px' }}>
                        Slug: {av.slug} | Voice: {av.voiceProfileId} | Style: {av.imageProfileId}
                      </div>
                    </div>
                    <div>
                      {av.status === 'ACTIVE' ? (
                        <button
                          onClick={() => handleUpdateAvatarStatus(av.id, 'ARCHIVED')}
                          className="btn btn-secondary"
                          style={{ padding: '6px 12px', fontSize: '12px' }}
                        >
                          Archive
                        </button>
                      ) : (
                        <button
                          onClick={() => handleUpdateAvatarStatus(av.id, 'ACTIVE')}
                          className="btn btn-primary"
                          style={{ padding: '6px 12px', fontSize: '12px' }}
                        >
                          Activate
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div style={styles.adminRight}>
              <h2 style={{ marginBottom: '16px' }}>🛡️ Audit &amp; Policy Moderation Logs</h2>
              <div style={styles.logsContainer}>
                {modLogs.length === 0 ? (
                  <p style={{ padding: '20px', color: '#64748b', textAlign: 'center', fontSize: '14px' }}>No policy violations logged.</p>
                ) : (
                  modLogs.map((log) => (
                    <div key={log.id} style={styles.logItem}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', fontWeight: 'bold' }}>
                        <span style={{ color: '#f43f5e' }}>{log.eventType}</span>
                        <span style={{ color: '#64748b' }}>
                          {new Date(log.createdAt).toLocaleTimeString()}
                        </span>
                      </div>
                      <div style={{ fontSize: '13px', margin: '4px 0', color: '#e2e8f0', fontFamily: 'monospace' }}>
                        &ldquo;{log.inputContent}&rdquo;
                      </div>
                      <div style={{ fontSize: '12px', color: '#94a3b8', fontStyle: 'italic' }}>
                        {log.details}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* Real-time Voice Call Overlay Modal */}
        {isVoiceCallActive && activeThread && (
          <div style={styles.voiceOverlay}>
            <div style={styles.voiceCard}>
              {/* Pulse Glowing Circle Aura based on Companion slug theme */}
              <div style={{
                ...styles.voiceAura,
                boxShadow: `0 0 40px 10px ${getAvatarThemeColor(activeThread.avatar.slug)}80`,
                borderColor: getAvatarThemeColor(activeThread.avatar.slug),
              }}>
                <span style={{ fontSize: '48px' }}>
                  {activeThread.avatar.slug === 'elara' ? '🔮' : activeThread.avatar.slug === 'kaelen' ? '🚀' : '⚡'}
                </span>
              </div>

              <h2 style={{ fontSize: '24px', fontWeight: 'bold', marginTop: '20px' }}>
                {activeThread.avatar.name}
              </h2>
              <p style={{ fontSize: '13px', color: '#94a3b8', fontStyle: 'italic', marginTop: '4px' }}>
                {activeThread.avatar.toneProfile}
              </p>

              {/* Status display */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', margin: '24px 0 10px' }}>
                <span style={{
                  width: '10px',
                  height: '10px',
                  borderRadius: '50%',
                  background: voiceCallStatus === 'listening' ? '#10b981' : voiceCallStatus === 'thinking' ? '#8b5cf6' : voiceCallStatus === 'speaking' ? '#ec4899' : '#f43f5e',
                  boxShadow: voiceCallStatus === 'listening' || voiceCallStatus === 'thinking' || voiceCallStatus === 'speaking' ? `0 0 10px ${voiceCallStatus === 'listening' ? '#10b981' : voiceCallStatus === 'thinking' ? '#8b5cf6' : '#ec4899'}` : 'none',
                }} />
                <span style={{ fontSize: '14px', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '1px' }}>
                  {voiceCallStatus === 'listening' ? 'Listening...' : voiceCallStatus === 'thinking' ? 'Thinking...' : voiceCallStatus === 'speaking' ? 'Speaking...' : voiceCallStatus === 'muted' ? 'Muted' : 'Idle'}
                </span>
              </div>

              {/* Live transcript text box */}
              <div style={styles.voiceTranscriptContainer}>
                {voiceTranscript ? (
                  <p style={{ color: '#f8fafc', fontSize: '15px', margin: 0 }}>
                    &ldquo;{voiceTranscript}&rdquo;
                  </p>
                ) : (
                  <p style={{ color: '#64748b', fontSize: '14px', fontStyle: 'italic', margin: 0 }}>
                    {voiceCallStatus === 'listening' ? "Speak when you are ready..." : "Silence"}
                  </p>
                )}
              </div>

              {/* Avatar response transcript */}
              <div style={styles.voiceResponseContainer}>
                <p style={{ fontSize: '14px', color: '#cbd5e1', lineHeight: '1.5', margin: 0 }}>
                  {voiceResponseText}
                </p>
              </div>

              {/* Control Buttons */}
              <div style={{ display: 'flex', gap: '16px', marginTop: '30px' }}>
                <button
                  onClick={toggleVoiceMute}
                  className="btn btn-secondary"
                  style={{
                    ...styles.voiceCtrlBtn,
                    background: voiceIsMuted ? '#f43f5e20' : 'rgba(255, 255, 255, 0.05)',
                    borderColor: voiceIsMuted ? '#f43f5e' : 'rgba(255, 255, 255, 0.1)',
                    color: voiceIsMuted ? '#f43f5e' : '#ffffff',
                  }}
                >
                  {voiceIsMuted ? '🎤 Unmute' : '🎙️ Mute'}
                </button>

                <button
                  onClick={endVoiceCall}
                  className="btn btn-primary"
                  style={{
                    ...styles.voiceCtrlBtn,
                    background: 'linear-gradient(135deg, #ef4444, #dc2626)',
                    fontWeight: 'bold',
                  }}
                >
                  🛑 End Call
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// INLINE STYLING SYSTEM (Ensures 100% responsiveness and no Tailwind version conflicts)
const styles = {
  authContainer: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: '100vh',
    width: '100vw',
    padding: '20px',
  } as React.CSSProperties,

  voiceOverlay: {
    position: 'fixed',
    top: 0,
    left: 0,
    width: '100vw',
    height: '100vh',
    background: 'rgba(5, 3, 15, 0.94)',
    backdropFilter: 'blur(16px)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 9999,
  } as React.CSSProperties,

  voiceCard: {
    background: 'rgba(20, 16, 36, 0.65)',
    border: '1px solid rgba(255, 255, 255, 0.08)',
    borderRadius: '24px',
    padding: '40px',
    maxWidth: '500px',
    width: '90%',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    textAlign: 'center',
    boxShadow: '0 20px 50px rgba(0, 0, 0, 0.8)',
  } as React.CSSProperties,

  voiceAura: {
    width: '120px',
    height: '120px',
    borderRadius: '50%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    border: '3px solid',
    background: 'rgba(0, 0, 0, 0.3)',
    transition: 'all 0.3s ease',
  } as React.CSSProperties,

  voiceTranscriptContainer: {
    background: 'rgba(0, 0, 0, 0.3)',
    border: '1px solid rgba(255, 255, 255, 0.03)',
    borderRadius: '12px',
    padding: '16px',
    width: '100%',
    minHeight: '60px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    margin: '10px 0',
  } as React.CSSProperties,

  voiceResponseContainer: {
    background: 'rgba(255, 255, 255, 0.02)',
    border: '1px solid rgba(255, 255, 255, 0.02)',
    borderRadius: '12px',
    padding: '16px',
    width: '100%',
    minHeight: '100px',
    maxHeight: '150px',
    overflowY: 'auto',
    margin: '10px 0',
    textAlign: 'left',
  } as React.CSSProperties,

  voiceCtrlBtn: {
    padding: '12px 24px',
    borderRadius: '30px',
    fontSize: '14px',
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    cursor: 'pointer',
    transition: 'all 0.2s ease',
    border: '1px solid',
  } as React.CSSProperties,
  
  authCard: {
    maxWidth: '450px',
    width: '100%',
    padding: '40px',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
  } as React.CSSProperties,

  authSubTitle: {
    fontSize: '14px',
    color: '#94a3b8',
    marginBottom: '30px',
    textTransform: 'uppercase',
    letterSpacing: '2px',
    textAlign: 'center',
  } as React.CSSProperties,

  authToggle: {
    marginTop: '20px',
    fontSize: '14px',
    color: '#94a3b8',
  } as React.CSSProperties,

  authLink: {
    color: '#a855f7',
    fontWeight: 'bold',
    cursor: 'pointer',
  } as React.CSSProperties,

  consentCard: {
    maxWidth: '650px',
    width: '100%',
    padding: '30px',
  } as React.CSSProperties,

  consentScrollable: {
    maxHeight: '300px',
    overflowY: 'auto',
    background: 'rgba(0, 0, 0, 0.4)',
    border: '1px solid rgba(255, 255, 255, 0.05)',
    borderRadius: '8px',
    padding: '16px',
    margin: '16px 0',
  } as React.CSSProperties,

  consentText: {
    fontSize: '13px',
    color: '#94a3b8',
    lineHeight: '1.6',
  } as React.CSSProperties,

  errorAlert: {
    background: 'rgba(244, 63, 94, 0.15)',
    color: '#f43f5e',
    padding: '12px',
    borderRadius: '8px',
    fontSize: '14px',
    marginBottom: '16px',
    border: '1px solid rgba(244, 63, 94, 0.3)',
    width: '100%',
  } as React.CSSProperties,

  mainLayout: {
    display: 'flex',
    flexDirection: 'column',
    height: '100vh',
    width: '100vw',
    overflow: 'hidden',
  } as React.CSSProperties,

  navBtn: {
    background: 'none',
    border: 'none',
    outline: 'none',
    cursor: 'pointer',
  } as React.CSSProperties,

  userBadge: {
    fontSize: '13px',
    color: '#a855f7',
    background: 'rgba(168, 85, 247, 0.12)',
    padding: '6px 12px',
    borderRadius: '20px',
    border: '1px solid rgba(168, 85, 247, 0.25)',
  } as React.CSSProperties,

  appBody: {
    flex: 1,
    display: 'flex',
    overflow: 'hidden',
    width: '100%',
  } as React.CSSProperties,

  chatTabContainer: {
    display: 'flex',
    width: '100%',
    height: '100%',
  } as React.CSSProperties,

  sidebarColumn: {
    width: '320px',
    borderRight: '1px solid var(--glass-border)',
    display: 'flex',
    flexDirection: 'column',
    padding: '20px 10px',
    background: 'rgba(10, 8, 20, 0.4)',
    overflowY: 'auto',
  } as React.CSSProperties,

  threadsList: {
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
  } as React.CSSProperties,

  threadItem: {
    padding: '12px 16px',
    borderRadius: '10px',
    cursor: 'pointer',
    borderLeft: '4px solid transparent',
    transition: 'all 0.2s ease',
  } as React.CSSProperties,

  avatarBrowsingList: {
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
  } as React.CSSProperties,

  avatarMiniCard: {
    padding: '16px',
    background: 'rgba(20, 16, 36, 0.4)',
  } as React.CSSProperties,

  messagesColumn: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    height: '100%',
    background: 'rgba(15, 12, 30, 0.25)',
  } as React.CSSProperties,

  chatHeader: {
    padding: '16px 24px',
    borderBottom: '1px solid var(--glass-border)',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    background: 'rgba(10, 8, 20, 0.6)',
  } as React.CSSProperties,

  messageFeed: {
    flex: 1,
    overflowY: 'auto',
    padding: '24px',
    display: 'flex',
    flexDirection: 'column',
    gap: '16px',
  } as React.CSSProperties,

  emptyFeedPlaceholder: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    height: '100%',
    color: '#64748b',
    textAlign: 'center',
  } as React.CSSProperties,

  messageWrapper: {
    display: 'flex',
    width: '100%',
  } as React.CSSProperties,

  messageBubble: {
    maxWidth: '70%',
    padding: '14px 18px',
    borderRadius: '16px',
    border: '1px solid transparent',
    position: 'relative',
    boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
  } as React.CSSProperties,

  messageText: {
    fontSize: '15px',
    lineHeight: '1.5',
    wordBreak: 'break-word',
    color: '#f8fafc',
  } as React.CSSProperties,

  aiBubbleActions: {
    marginTop: '10px',
    borderTop: '1px solid rgba(255,255,255,0.06)',
    paddingTop: '8px',
  } as React.CSSProperties,

  bubbleActionBtn: {
    padding: '4px 8px',
    fontSize: '11px',
    borderRadius: '4px',
  } as React.CSSProperties,

  chatInputForm: {
    padding: '20px 24px',
    display: 'flex',
    background: 'rgba(10, 8, 20, 0.7)',
    borderTop: '1px solid var(--glass-border)',
  } as React.CSSProperties,

  generationColumn: {
    width: '320px',
    borderLeft: '1px solid var(--glass-border)',
    padding: '20px',
    background: 'rgba(10, 8, 20, 0.4)',
    display: 'flex',
    flexDirection: 'column',
    overflowY: 'auto',
  } as React.CSSProperties,

  jobsList: {
    display: 'flex',
    flexDirection: 'column',
    gap: '10px',
  } as React.CSSProperties,

  jobItem: {
    background: 'rgba(30, 24, 54, 0.4)',
    border: '1px solid var(--glass-border)',
    borderRadius: '8px',
    padding: '10px 12px',
  } as React.CSSProperties,

  jobProgressBarContainer: {
    width: '100%',
    height: '4px',
    background: 'rgba(0,0,0,0.3)',
    borderRadius: '2px',
    overflow: 'hidden',
    marginTop: '8px',
  } as React.CSSProperties,

  jobProgressBar: {
    height: '100%',
    transition: 'width 0.4s ease',
  } as React.CSSProperties,

  galleryCard: {
    padding: '16px',
    display: 'flex',
    flexDirection: 'column',
  } as React.CSSProperties,

  galleryImageContainer: {
    width: '100%',
    aspectRatio: '1',
    borderRadius: '8px',
    overflow: 'hidden',
    background: '#000',
    border: '1px solid rgba(255,255,255,0.05)',
  } as React.CSSProperties,

  galleryImg: {
    width: '100%',
    height: '100%',
    objectFit: 'contain',
  } as React.CSSProperties,

  galleryAudioContainer: {
    width: '100%',
    height: '120px',
    borderRadius: '8px',
    background: 'rgba(30, 24, 54, 0.4)',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    border: '1px solid rgba(255,255,255,0.05)',
  } as React.CSSProperties,

  adminTabContainer: {
    display: 'flex',
    padding: '24px',
    gap: '24px',
    width: '100%',
    height: '100%',
    overflowY: 'auto',
  } as React.CSSProperties,

  adminLeft: {
    flex: 1,
    minWidth: '400px',
  } as React.CSSProperties,

  adminRight: {
    width: '450px',
    display: 'flex',
    flexDirection: 'column',
  } as React.CSSProperties,

  adminAvatarsList: {
    display: 'flex',
    flexDirection: 'column',
    gap: '10px',
    marginTop: '16px',
  } as React.CSSProperties,

  adminAvatarItem: {
    padding: '16px',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  } as React.CSSProperties,

  logsContainer: {
    maxHeight: '600px',
    overflowY: 'auto',
    background: 'rgba(0,0,0,0.3)',
    border: '1px solid var(--glass-border)',
    borderRadius: '12px',
    padding: '16px',
  } as React.CSSProperties,

  logItem: {
    padding: '12px',
    borderBottom: '1px solid rgba(255,255,255,0.04)',
  } as React.CSSProperties,
};
