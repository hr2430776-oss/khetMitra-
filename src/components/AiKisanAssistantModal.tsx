import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Customer } from '../types.ts';
import { useLanguage } from '../context/LanguageContext.tsx';
import {
  Sprout,
  Send,
  Camera,
  Mic,
  MicOff,
  RotateCcw,
  X,
  Copy,
  Check,
  Tractor,
  Wheat,
  Bug,
  CloudSun,
  AlertCircle,
  Loader2,
  Bot,
  Square,
  RefreshCw,
  Globe,
  Brain,
  Zap,
  History,
  Plus,
  Trash2,
  Volume2,
  VolumeX,
  ExternalLink,
  PanelLeft,
} from 'lucide-react';

interface SourceCitation {
  title: string;
  url: string;
}

interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  imageDataUrl?: string;
  sources?: SourceCitation[];
  toolsUsed?: string[];
  createdAt: string;
}

interface SavedThread {
  id: string;
  title: string;
  conversationId?: string;
  messages: AssistantMessage[];
  updatedAt: string;
}

interface AiKisanAssistantModalProps {
  isOpen: boolean;
  onClose: () => void;
  customer?: Customer | null;
  initialPrompt?: string;
  onOpenBookMachine?: () => void;
  onOpenFairPrice?: () => void;
}

const THREADS_STORAGE_KEY = 'krishnova_ai_threads_v2';

function loadSavedThreads(): SavedThread[] {
  try {
    const raw = localStorage.getItem(THREADS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 40) : [];
  } catch {
    return [];
  }
}

function persistSavedThreads(threads: SavedThread[]) {
  try {
    // Strip large inline image blobs from archived storage to keep localStorage fast and safe
    const slim = threads.slice(0, 40).map((t) => ({
      ...t,
      messages: t.messages.slice(-80).map((m) => ({
        ...m,
        imageDataUrl:
          m.imageDataUrl && m.imageDataUrl.length < 40_000 ? m.imageDataUrl : undefined,
      })),
    }));
    localStorage.setItem(THREADS_STORAGE_KEY, JSON.stringify(slim));
  } catch {
    // Ignore storage quota errors silently
  }
}

async function compressAssistantImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image format'));
      img.onload = () => {
        const maxDim = 960;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function getOrCreateClientKey(): string {
  try {
    const existing = sessionStorage.getItem('krishnova_ai_client_key');
    if (existing) return existing;
    const created = `km_${Math.random().toString(36).slice(2)}_${Date.now().toString(36)}`;
    sessionStorage.setItem('krishnova_ai_client_key', created);
    return created;
  } catch {
    return 'km_guest';
  }
}

// Rich safe JSX inline formatter supporting bold (**), italic (*), inline code (`), and markdown links
function renderFormattedInline(text: string): React.ReactNode[] {
  const tokenRegex = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*|\[[^\]]+\]\(https?:\/\/[^)]+\))/g;
  const parts = text.split(tokenRegex);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-extrabold text-slate-950">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded-md bg-slate-200/80 text-emerald-950 font-mono text-[12px]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={idx} className="italic text-slate-900">
          {part.slice(1, -1)}
        </em>
      );
    }
    const linkMatch = /^\[([^\]]+)\]\((https?:\/\/[^)]+)\)$/.exec(part);
    if (linkMatch) {
      return (
        <a
          key={idx}
          href={linkMatch[2]}
          target="_blank"
          rel="noopener noreferrer"
          className="underline font-semibold text-emerald-800 hover:text-emerald-600"
        >
          {linkMatch[1]}
        </a>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function FormattedAssistantReply({ text }: { text: string }) {
  const lines = text.split('\n');
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (!trimmed) {
      blocks.push(<div key={`sp-${i}`} className="h-1" />);
      i++;
      continue;
    }

    // Fenced code blocks ```
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      i++; // skip closing ```
      blocks.push(
        <div
          key={`code-${i}`}
          className="my-2 rounded-xl overflow-hidden border border-slate-700 bg-slate-900 text-slate-100 text-xs"
        >
          {lang && (
            <div className="px-3 py-1 bg-slate-800 text-[10px] font-mono uppercase tracking-wider text-slate-300 border-b border-slate-700">
              {lang}
            </div>
          )}
          <pre className="p-3 overflow-x-auto font-mono leading-relaxed">
            <code>{codeLines.join('\n')}</code>
          </pre>
        </div>
      );
      continue;
    }

    // Markdown table | a | b |
    if (
      trimmed.startsWith('|') &&
      i + 1 < lines.length &&
      /^\s*\|?[\s:-]+\|/.test(lines[i + 1].trim())
    ) {
      const parseRow = (row: string) =>
        row
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => c.trim());

      const headers = parseRow(trimmed);
      i += 2; // skip header and separator row
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(parseRow(lines[i]));
        i++;
      }

      blocks.push(
        <div key={`tbl-${i}`} className="my-2 overflow-x-auto rounded-xl border border-slate-300/80">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-emerald-950/10 text-emerald-950 font-extrabold">
              <tr>
                {headers.map((h, hIdx) => (
                  <th key={hIdx} className="px-2.5 py-2 border-b border-slate-300/70">
                    {renderFormattedInline(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 bg-white/60">
              {rows.map((r, rIdx) => (
                <tr key={rIdx}>
                  {headers.map((_, cIdx) => (
                    <td key={cIdx} className="px-2.5 py-1.5 text-slate-800 align-top">
                      {renderFormattedInline(r[cIdx] || '')}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Headings
    if (/^#{1,3}\s+/.test(trimmed)) {
      const levelMatch = /^(#{1,3})\s+(.*)$/.exec(trimmed);
      const hashes = levelMatch?.[1]?.length || 3;
      const headingText = levelMatch?.[2] || trimmed;
      blocks.push(
        <p
          key={`hd-${i}`}
          className={`font-black text-emerald-950 pt-1.5 ${
            hashes === 1 ? 'text-base' : hashes === 2 ? 'text-[15px]' : 'text-sm'
          }`}
        >
          {renderFormattedInline(headingText)}
        </p>
      );
      i++;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      blocks.push(
        <div
          key={`bq-${i}`}
          className="border-l-3 border-emerald-600 pl-3 py-0.5 text-slate-700 italic bg-emerald-50/60 rounded-r-lg"
        >
          {renderFormattedInline(trimmed.replace(/^>\s?/, ''))}
        </div>
      );
      i++;
      continue;
    }

    // Horizontal rule
    if (/^---+$/.test(trimmed)) {
      blocks.push(<hr key={`hr-${i}`} className="border-slate-300/70 my-2" />);
      i++;
      continue;
    }

    // Bullet lists
    if (/^[-*•]\s+/.test(trimmed)) {
      const content = trimmed.replace(/^[-*•]\s+/, '');
      blocks.push(
        <div key={`ul-${i}`} className="flex items-start gap-2 pl-1">
          <span className="text-emerald-700 font-black mt-0.5 shrink-0">•</span>
          <div className="flex-1">{renderFormattedInline(content)}</div>
        </div>
      );
      i++;
      continue;
    }

    // Numbered lists
    if (/^\d+[.)]\s+/.test(trimmed)) {
      const numMatch = /^(\d+[.)])\s+(.*)$/.exec(trimmed);
      if (numMatch) {
        blocks.push(
          <div key={`ol-${i}`} className="flex items-start gap-2 pl-1">
            <span className="text-emerald-800 font-extrabold tabular-nums shrink-0">
              {numMatch[1]}
            </span>
            <div className="flex-1">{renderFormattedInline(numMatch[2])}</div>
          </div>
        );
        i++;
        continue;
      }
    }

    // Regular paragraph
    blocks.push(<p key={`p-${i}`}>{renderFormattedInline(trimmed)}</p>);
    i++;
  }

  return <div className="space-y-1.5 text-sm leading-relaxed text-slate-800">{blocks}</div>;
}

export const AiKisanAssistantModal: React.FC<AiKisanAssistantModalProps> = ({
  isOpen,
  onClose,
  customer = null,
  initialPrompt,
  onOpenBookMachine,
  onOpenFairPrice,
}) => {
  const { language } = useLanguage();
  const [threads, setThreads] = useState<SavedThread[]>(() => loadSavedThreads());
  const [activeThreadId, setActiveThreadId] = useState<string>(() => `thr_${Date.now()}`);
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [conversationId, setConversationId] = useState<string | undefined>(undefined);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  const [inputText, setInputText] = useState('');
  const [attachedImage, setAttachedImage] = useState<string | null>(null);
  const [reasoningMode, setReasoningMode] = useState<'fast' | 'deep'>('fast');
  const [webSearchEnabled, setWebSearchEnabled] = useState<boolean>(true);

  const [isStreaming, setIsStreaming] = useState(false);
  const [liveStatusLabel, setLiveStatusLabel] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [lastFailedPayload, setLastFailedPayload] = useState<{
    text: string;
    imageDataUrl?: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const recognitionRef = useRef<any>(null);
  const streamAbortRef = useRef<AbortController | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const speechSupported =
    typeof window !== 'undefined' &&
    Boolean((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);
  const ttsSupported =
    typeof window !== 'undefined' && typeof window.speechSynthesis !== 'undefined';

  // Auto-save active thread whenever messages settle
  useEffect(() => {
    if (messages.length === 0) return;
    const firstUserMsg = messages.find((m) => m.role === 'user')?.text || 'Kisan Chat';
    const cleanTitle = firstUserMsg.replace(/\s+/g, ' ').trim().slice(0, 46);
    setThreads((prev) => {
      const updatedThread: SavedThread = {
        id: activeThreadId,
        title: cleanTitle || 'Kisan Chat',
        conversationId,
        messages,
        updatedAt: new Date().toISOString(),
      };
      const others = prev.filter((t) => t.id !== activeThreadId);
      const next = [updatedThread, ...others].slice(0, 20);
      persistSavedThreads(next);
      return next;
    });
  }, [messages, activeThreadId, conversationId]);

  useEffect(() => {
    if (!isOpen) return;

    if (initialPrompt) {
      setInputText(initialPrompt);
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {}
        setIsListening(false);
      }
      if (ttsSupported) {
        try {
          window.speechSynthesis.cancel();
        } catch {}
        setSpeakingMsgId(null);
      }
    };
  }, [isOpen, initialPrompt, ttsSupported]);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isStreaming, liveStatusLabel, isOpen]);

  // Auto-grow composer textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }, [inputText]);

  const stopGeneration = useCallback(() => {
    if (streamAbortRef.current) {
      streamAbortRef.current.abort();
      streamAbortRef.current = null;
    }
    setIsStreaming(false);
    setLiveStatusLabel(null);
  }, []);

  if (!isOpen) return null;

  const quickPrompts =
    language === 'hi'
      ? [
          {
            id: 'disease',
            icon: Bug,
            label: 'फसल रोग व कीट जांच',
            prompt:
              'मेरी फसल की पत्तियों में पीलापन और दाग दिख रहे हैं। संभावित कारण, पहचान और सुरक्षित उपचार की तालिका बनाएं।',
          },
          {
            id: 'machine',
            icon: Tractor,
            label: 'लाइव मशीनरी व खर्च गणना',
            prompt:
              'KrishNova पर अभी कौन-कौन सी मशीनें और पार्टनर ट्रैक्टर उपलब्ध हैं? 4 एकड़ जुताई का अनुमानित खर्च और कूपन बचत बताएं।',
          },
          {
            id: 'msp',
            icon: Wheat,
            label: 'MSP, सरकारी योजना व बिक्री',
            prompt:
              'अभी गेहूँ और धान का सरकारी MSP क्या है और KrishNova उचित मूल्य मंडी पर ज्यादा कीमत पाने के लिए नमी व ग्रेडिंग कैसे रखें?',
          },
          {
            id: 'weather',
            icon: CloudSun,
            label: 'खाद, सिंचाई व गहन सलाह',
            prompt:
              'गेहूँ व धान के लिए यूरिया, डीएपी और पोटाश की संतुलित मात्रा व सिंचाई की महत्वपूर्ण अवस्थाएं चार्ट में बताएं।',
          },
        ]
      : [
          {
            id: 'disease',
            icon: Bug,
            label: 'Crop Pest & Diagnosis',
            prompt:
              'My crop leaves are showing yellowing and brown spots. Compare the likely causes, symptoms to check, and practical IPM remedies in a table.',
          },
          {
            id: 'machine',
            icon: Tractor,
            label: 'Live Fleet & Cost Estimate',
            prompt:
              'Check live KrishNova machines & partner tractors available now, and calculate the estimated cost for 4 acres with any active coupon savings.',
          },
          {
            id: 'msp',
            icon: Wheat,
            label: 'Govt MSP & Fair Price Selling',
            prompt:
              'Check current Govt MSP rates and live Fair Price Marketplace lots on KrishNova, plus grain moisture & grading tips to get maximum price.',
          },
          {
            id: 'weather',
            icon: CloudSun,
            label: 'NPK, Schemes & Farm Plan',
            prompt:
              'Create a practical NPK fertilizer schedule, irrigation timing checklist, and highlight key latest Indian farmer schemes like PM-KISAN / PMFBY.',
          },
        ];

  const handleToggleVoice = () => {
    if (!speechSupported) return;
    if (isListening && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {}
      setIsListening(false);
      return;
    }

    try {
      const SpeechRec =
        (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      const recognition = new SpeechRec();
      recognition.lang = language === 'hi' ? 'hi-IN' : 'en-IN';
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;

      recognition.onresult = (event: any) => {
        const transcript = event?.results?.[0]?.[0]?.transcript || '';
        if (transcript) {
          setInputText((prev) => (prev ? `${prev} ${transcript}` : transcript));
        }
      };
      recognition.onerror = () => setIsListening(false);
      recognition.onend = () => setIsListening(false);

      recognitionRef.current = recognition;
      setIsListening(true);
      recognition.start();
    } catch {
      setIsListening(false);
    }
  };

  const handleToggleSpeak = (msgId: string, text: string) => {
    if (!ttsSupported) return;
    if (speakingMsgId === msgId) {
      window.speechSynthesis.cancel();
      setSpeakingMsgId(null);
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const plain = text
        .replace(/```[\s\S]*?```/g, ' ')
        .replace(/[#*`>|_]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      const utterance = new SpeechSynthesisUtterance(plain);
      const hasDevanagari = /[\u0900-\u097F]/.test(plain);
      utterance.lang = hasDevanagari ? 'hi-IN' : 'en-IN';
      utterance.rate = 1.0;
      utterance.onend = () => setSpeakingMsgId(null);
      utterance.onerror = () => setSpeakingMsgId(null);
      setSpeakingMsgId(msgId);
      window.speechSynthesis.speak(utterance);
    } catch {
      setSpeakingMsgId(null);
    }
  };

  const handleSelectImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressAssistantImage(file);
      setAttachedImage(dataUrl);
      setErrorMsg(null);
    } catch {
      setErrorMsg(
        language === 'hi'
          ? 'फोटो लोड नहीं हो सकी। कृपया दूसरी JPG/PNG फोटो चुनें।'
          : 'Could not process image. Please choose another JPG or PNG photo.'
      );
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const sendTurn = async (params: {
    textToSend: string;
    imageToSend?: string;
    historySnapshot: Array<{ role: 'user' | 'assistant'; text: string }>;
    appendUserBubble: boolean;
  }) => {
    const { textToSend, imageToSend, historySnapshot, appendUserBubble } = params;
    if (!textToSend && !imageToSend) return;

    setErrorMsg(null);
    setLastFailedPayload(null);

    if (appendUserBubble) {
      const userMsg: AssistantMessage = {
        id: `u_${Date.now()}`,
        role: 'user',
        text:
          textToSend ||
          (language === 'hi' ? 'फसल की फोटो जांच के लिए भेजी गई' : 'Crop photo uploaded for analysis'),
        imageDataUrl: imageToSend,
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, userMsg]);
      setInputText('');
      setAttachedImage(null);
    }

    const assistantMsgId = `a_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    setMessages((prev) => [
      ...prev,
      {
        id: assistantMsgId,
        role: 'assistant',
        text: '',
        createdAt: new Date().toISOString(),
      },
    ]);

    setIsStreaming(true);
    setLiveStatusLabel(
      language === 'hi'
        ? reasoningMode === 'deep'
          ? 'गहन विश्लेषण कर रहा है...'
          : 'विचार कर रहा है...'
        : reasoningMode === 'deep'
        ? 'Thinking deeply...'
        : 'Thinking...'
    );

    const controller = new AbortController();
    streamAbortRef.current = controller;

    try {
      const customerToken = localStorage.getItem('krishnova_customer_token') || '';
      const res = await fetch('/api/kisan-assistant/stream', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(customerToken ? { Authorization: `Bearer ${customerToken}` } : {}),
        },
        signal: controller.signal,
        body: JSON.stringify({
          message: textToSend,
          language,
          conversationId,
          clientKey: getOrCreateClientKey(),
          imageDataUrl: imageToSend,
          history: historySnapshot,
          reasoningMode,
          webSearchEnabled,
        }),
      });

      if (!res.ok || !res.body) {
        throw new Error(`HTTP ${res.status}`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let accumulatedText = '';
      let receivedSources: SourceCitation[] = [];
      let receivedTools: string[] = [];
      let streamHadError = false;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const chunks = buffer.split('\n\n');
        buffer = chunks.pop() || '';

        for (const chunk of chunks) {
          const dataLines = chunk
            .split('\n')
            .filter((l) => l.startsWith('data: '))
            .map((l) => l.slice(6));
          for (const jsonStr of dataLines) {
            if (!jsonStr.trim()) continue;
            let ev: any;
            try {
              ev = JSON.parse(jsonStr);
            } catch {
              continue;
            }

            if (ev.type === 'status' && ev.label) {
              setLiveStatusLabel(ev.label);
            } else if (ev.type === 'delta' && typeof ev.text === 'string') {
              setLiveStatusLabel(null);
              accumulatedText += ev.text;
              const snapshotText = accumulatedText;
              setMessages((prev) =>
                prev.map((m) => (m.id === assistantMsgId ? { ...m, text: snapshotText } : m))
              );
            } else if (ev.type === 'sources' && Array.isArray(ev.sources)) {
              receivedSources = ev.sources;
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantMsgId ? { ...m, sources: receivedSources } : m
                )
              );
            } else if (ev.type === 'meta' && Array.isArray(ev.toolsUsed)) {
              receivedTools = ev.toolsUsed;
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantMsgId ? { ...m, toolsUsed: receivedTools } : m
                )
              );
            } else if (ev.type === 'done') {
              if (ev.conversationId) {
                setConversationId(ev.conversationId);
              }
              const finalText = ev.reply || accumulatedText;
              const finalSources = Array.isArray(ev.sources) ? ev.sources : receivedSources;
              const finalTools = Array.isArray(ev.toolsUsed) ? ev.toolsUsed : receivedTools;
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantMsgId
                    ? {
                        ...m,
                        text: finalText,
                        sources: finalSources.length ? finalSources : m.sources,
                        toolsUsed: finalTools.length ? finalTools : m.toolsUsed,
                      }
                    : m
                )
              );
            } else if (ev.type === 'error') {
              streamHadError = true;
              setMessages((prev) => prev.filter((m) => m.id !== assistantMsgId || m.text.trim()));
              setLastFailedPayload({ text: textToSend, imageDataUrl: imageToSend });
              setErrorMsg(
                ev.message ||
                  (language === 'hi'
                    ? 'AI सहायक से उत्तर नहीं मिल सका।'
                    : 'Could not get a response from AI Assistant.')
              );
            }
          }
        }
      }

      if (!streamHadError && !accumulatedText.trim() && !controller.signal.aborted) {
        setMessages((prev) => prev.filter((m) => m.id !== assistantMsgId || m.text.trim()));
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        // User stopped stream cleanly — keep partial answer if non-empty
        setMessages((prev) => prev.filter((m) => m.id !== assistantMsgId || m.text.trim()));
      } else {
        setMessages((prev) => prev.filter((m) => m.id !== assistantMsgId || m.text.trim()));
        setLastFailedPayload({ text: textToSend, imageDataUrl: imageToSend });
        setErrorMsg(
          language === 'hi'
            ? 'नेटवर्क समस्या के कारण AI सहायक से संपर्क नहीं हो सका।'
            : 'Network error while contacting AI Assistant. Please retry.'
        );
      }
    } finally {
      streamAbortRef.current = null;
      setIsStreaming(false);
      setLiveStatusLabel(null);
    }
  };

  const handleSendMessage = async (overrideText?: string, overrideImage?: string) => {
    if (isStreaming) return;
    const textToSend = (overrideText !== undefined ? overrideText : inputText).trim();
    const imageToSend = overrideImage !== undefined ? overrideImage : attachedImage || undefined;
    if (!textToSend && !imageToSend) return;

    const historySnapshot = messages
      .filter((m) => m.text.trim())
      .slice(-30)
      .map((m) => ({ role: m.role, text: m.text }));

    await sendTurn({
      textToSend,
      imageToSend,
      historySnapshot,
      appendUserBubble: overrideText === undefined || overrideText !== lastFailedPayload?.text,
    });
  };

  const handleRegenerateLast = async () => {
    if (isStreaming || messages.length === 0) return;
    // Find last user message
    let lastUserIdx = -1;
    for (let idx = messages.length - 1; idx >= 0; idx--) {
      if (messages[idx].role === 'user') {
        lastUserIdx = idx;
        break;
      }
    }
    if (lastUserIdx === -1) return;

    const lastUserMsg = messages[lastUserIdx];
    const truncated = messages.slice(0, lastUserIdx + 1);
    const historySnapshot = truncated
      .slice(0, -1)
      .filter((m) => m.text.trim())
      .slice(-30)
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages(truncated);
    await sendTurn({
      textToSend: lastUserMsg.text,
      imageToSend: lastUserMsg.imageDataUrl,
      historySnapshot,
      appendUserBubble: false,
    });
  };

  const handleStartNewChat = async () => {
    stopGeneration();
    const oldConv = conversationId;
    setActiveThreadId(`thr_${Date.now()}`);
    setMessages([]);
    setConversationId(undefined);
    setErrorMsg(null);
    setLastFailedPayload(null);
    setAttachedImage(null);
    setIsSidebarOpen(false);

    if (oldConv) {
      try {
        const customerToken = localStorage.getItem('krishnova_customer_token') || '';
        await fetch('/api/kisan-assistant/reset', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(customerToken ? { Authorization: `Bearer ${customerToken}` } : {}),
          },
          body: JSON.stringify({
            conversationId: oldConv,
            clientKey: getOrCreateClientKey(),
          }),
        });
      } catch {}
    }
  };

  const handleLoadThread = (thr: SavedThread) => {
    stopGeneration();
    setActiveThreadId(thr.id);
    setMessages(thr.messages || []);
    setConversationId(thr.conversationId);
    setErrorMsg(null);
    setLastFailedPayload(null);
    setIsSidebarOpen(false);
  };

  const handleDeleteThread = (e: React.MouseEvent, threadId: string) => {
    e.stopPropagation();
    setThreads((prev) => {
      const next = prev.filter((t) => t.id !== threadId);
      persistSavedThreads(next);
      return next;
    });
    if (activeThreadId === threadId) {
      setActiveThreadId(`thr_${Date.now()}`);
      setMessages([]);
      setConversationId(undefined);
    }
  };

  const handleCopyReply = async (msgId: string, text: string) => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
        setCopiedMsgId(msgId);
        window.setTimeout(() => {
          setCopiedMsgId((curr) => (curr === msgId ? null : curr));
        }, 2000);
      }
    } catch {}
  };

  const lastAssistantId = (() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === 'assistant') return messages[i].id;
    }
    return null;
  })();

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/70 backdrop-blur-sm p-0 sm:p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-kisan-assistant-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="w-full sm:max-w-5xl h-[94dvh] sm:h-[88vh] rounded-t-3xl sm:rounded-3xl neu-surface overflow-hidden shadow-2xl border border-white/80 animate-slide-up-sheet flex flex-col">
        {/* Top Glassmorphic Header */}
        <div className="bg-gradient-to-br from-emerald-950 via-emerald-900 to-teal-900 text-white px-3.5 sm:px-5 py-3.5 flex items-center justify-between gap-2 border-b border-emerald-700/40 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setIsSidebarOpen((o) => !o)}
              aria-label={language === 'hi' ? 'चैट इतिहास' : 'Chat history'}
              title={language === 'hi' ? 'चैट इतिहास' : 'Chat History'}
              className="min-w-[40px] min-h-[40px] rounded-xl bg-white/10 hover:bg-white/20 text-emerald-100 flex items-center justify-center cursor-pointer transition shrink-0"
            >
              <PanelLeft className="w-4 h-4" />
            </button>

            <div className="w-10 h-10 rounded-2xl bg-amber-400/20 border border-amber-300/40 flex items-center justify-center shrink-0">
              <Sprout className="w-5 h-5 text-amber-300" />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2
                  id="ai-kisan-assistant-title"
                  className="font-black text-sm sm:text-base leading-tight truncate"
                >
                  {language === 'hi' ? 'KrishNova AI सहायक' : 'KrishNova AI Assistant'}
                </h2>
                <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-400/20 text-emerald-200 border border-emerald-400/30">
                  {reasoningMode === 'deep'
                    ? language === 'hi'
                      ? 'डीप थिंक'
                      : 'Deep Think'
                    : language === 'hi'
                    ? 'फास्ट Pro'
                    : 'Fast Pro'}
                </span>
              </div>
              <p className="text-[11px] text-emerald-100/85 mt-0.5 truncate">
                {language === 'hi'
                  ? 'लाइव स्ट्रीमिंग • वेब सर्च • KrishNova लाइव डेटा टूल्स'
                  : 'Live Streaming • Web Search • KrishNova Live Fleet & MSP Tools'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleStartNewChat}
              aria-label={language === 'hi' ? 'नई चैट' : 'New chat'}
              title={language === 'hi' ? 'नई चैट' : 'New chat'}
              className="min-h-[40px] px-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-emerald-100 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">
                {language === 'hi' ? 'नई चैट' : 'New Chat'}
              </span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label={language === 'hi' ? 'बंद करें' : 'Close assistant'}
              className="min-w-[40px] min-h-[40px] rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body: Collapsible History Sidebar + Main Conversation Pane */}
        <div className="flex-1 flex min-h-0 relative">
          {/* History Drawer / Sidebar */}
          {isSidebarOpen && (
            <aside className="absolute sm:static inset-y-0 left-0 z-20 w-72 bg-slate-900 text-slate-100 border-r border-slate-800 flex flex-col shrink-0 shadow-2xl sm:shadow-none">
              <div className="p-3 border-b border-slate-800 flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-emerald-300 flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5" />
                  {language === 'hi' ? 'पिछली बातचीत' : 'Recent Conversations'}
                </span>
                <button
                  type="button"
                  onClick={handleStartNewChat}
                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>{language === 'hi' ? 'नया' : 'New'}</span>
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-2 space-y-1">
                {threads.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-8 px-3">
                    {language === 'hi'
                      ? 'आपकी चैट यहाँ सहेजी जाएंगी।'
                      : 'Your conversations will appear here automatically.'}
                  </p>
                ) : (
                  threads.map((thr) => {
                    const active = thr.id === activeThreadId;
                    return (
                      <div
                        key={thr.id}
                        onClick={() => handleLoadThread(thr)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') handleLoadThread(thr);
                        }}
                        className={`group rounded-xl px-2.5 py-2 text-xs cursor-pointer flex items-center justify-between gap-2 transition ${
                          active
                            ? 'bg-emerald-500/20 border border-emerald-500/40 text-white font-bold'
                            : 'hover:bg-slate-800 text-slate-300'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="truncate">{thr.title}</div>
                          <div className="text-[10px] text-slate-400">
                            {thr.messages.length}{' '}
                            {language === 'hi' ? 'संदेश' : 'msgs'}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => handleDeleteThread(e, thr.id)}
                          aria-label="Delete thread"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-700/60 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </aside>
          )}

          {/* Main Chat Column */}
          <div className="flex-1 flex flex-col min-w-0 min-h-0">
            {/* Scrollable Messages */}
            <div className="flex-1 overflow-y-auto px-3.5 sm:px-6 py-4 space-y-4">
              {messages.length === 0 ? (
                <div className="max-w-2xl mx-auto space-y-5 py-2">
                  {/* Welcome Card */}
                  <div className="neu-card rounded-3xl p-4 sm:p-5 space-y-3">
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-2xl bg-emerald-900 text-amber-300 flex items-center justify-center shrink-0">
                        <Bot className="w-5 h-5" />
                      </div>
                      <div className="space-y-1 min-w-0">
                        <h3 className="font-black text-base text-slate-900">
                          {customer
                            ? language === 'hi'
                              ? `राम राम ${customer.fullName} जी!`
                              : `Namaste, ${customer.fullName}!`
                            : language === 'hi'
                            ? 'KrishNova AI में आपका स्वागत है'
                            : 'Welcome to KrishNova AI'}
                        </h3>
                        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                          {language === 'hi'
                            ? 'ChatGPT व Claude जैसी गहन समझ और लाइव KrishNova डेटा के साथ — फसल फोटो जांच, लाइव ट्रैक्टर रेट व बुकिंग खर्च, सरकारी MSP, वेब खोज या किसी भी प्रश्न का तुरंत उत्तर पाएं।'
                            : 'Ask anything with ChatGPT/Claude-grade reasoning grounded in live KrishNova data and web search — crop leaf diagnosis, real fleet rates & cost calculations, Govt MSP, schemes, writing, or general help.'}
                        </p>
                      </div>
                    </div>

                    {(onOpenBookMachine || onOpenFairPrice) && (
                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-300/60">
                        {onOpenBookMachine && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onOpenBookMachine();
                            }}
                            className="min-h-[38px] px-3.5 py-1.5 rounded-xl neu-btn text-emerald-900 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                          >
                            <Tractor className="w-4 h-4 text-emerald-700" />
                            <span>{language === 'hi' ? 'मशीन बुक करें' : 'Book Equipment'}</span>
                          </button>
                        )}
                        {onOpenFairPrice && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onOpenFairPrice();
                            }}
                            className="min-h-[38px] px-3.5 py-1.5 rounded-xl neu-btn text-amber-900 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                          >
                            <Wheat className="w-4 h-4 text-amber-600" />
                            <span>{language === 'hi' ? 'उचित मूल्य मंडी' : 'Fair Price Mandi'}</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Quick Prompt Grid */}
                  <div className="space-y-2.5">
                    <p className="text-xs font-extrabold text-slate-600 px-1">
                      {language === 'hi' ? 'त्वरित विषय आज़माएं:' : 'Try Asking:'}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {quickPrompts.map((item) => {
                        const Icon = item.icon;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => handleSendMessage(item.prompt)}
                            className="min-h-[54px] text-left neu-card-sm hover:bg-white rounded-2xl p-3.5 flex items-start gap-3 transition cursor-pointer active:scale-[0.99]"
                          >
                            <div className="w-9 h-9 rounded-xl neu-inset text-emerald-800 flex items-center justify-center shrink-0">
                              <Icon className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <p className="font-extrabold text-xs sm:text-sm text-slate-900 leading-snug">
                                {item.label}
                              </p>
                              <p className="text-[11px] text-slate-600 line-clamp-2 mt-0.5">
                                {item.prompt}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="max-w-3xl mx-auto space-y-4">
                  {messages.map((msg) => {
                    const isUser = msg.role === 'user';
                    const isCurrentlyStreamingThis =
                      !isUser && isStreaming && msg.id === lastAssistantId;

                    return (
                      <div
                        key={msg.id}
                        className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                      >
                        <div
                          className={`max-w-[92%] sm:max-w-[85%] rounded-2xl p-3.5 sm:p-4 space-y-2 ${
                            isUser
                              ? 'bg-emerald-900 text-white shadow-md rounded-br-md'
                              : 'neu-card text-slate-900 rounded-bl-md w-full sm:w-auto'
                          }`}
                        >
                          {msg.imageDataUrl && (
                            <img
                              src={msg.imageDataUrl}
                              alt={language === 'hi' ? 'फसल फोटो' : 'Crop attachment'}
                              className="w-full max-w-[240px] max-h-48 object-cover rounded-xl border border-white/25"
                            />
                          )}

                          {isUser ? (
                            <p className="text-sm leading-relaxed whitespace-pre-wrap">{msg.text}</p>
                          ) : (
                            <>
                              <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-300/60">
                                <span className="text-[11px] font-extrabold text-emerald-900 flex items-center gap-1.5">
                                  <Sprout className="w-3.5 h-3.5 text-emerald-700" />
                                  <span>
                                    {language === 'hi' ? 'KrishNova AI' : 'KrishNova AI'}
                                  </span>
                                  {isCurrentlyStreamingThis && liveStatusLabel && (
                                    <span className="inline-flex items-center gap-1 ml-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                      <span>{liveStatusLabel}</span>
                                    </span>
                                  )}
                                </span>

                                {!isCurrentlyStreamingThis && msg.text && (
                                  <div className="flex items-center gap-1">
                                    {ttsSupported && (
                                      <button
                                        type="button"
                                        onClick={() => handleToggleSpeak(msg.id, msg.text)}
                                        aria-label={language === 'hi' ? 'सुनें' : 'Read aloud'}
                                        title={language === 'hi' ? 'बोलकर सुनें' : 'Listen'}
                                        className="min-w-[30px] min-h-[28px] px-2 rounded-lg neu-btn text-[11px] font-bold text-slate-700 flex items-center gap-1 cursor-pointer"
                                      >
                                        {speakingMsgId === msg.id ? (
                                          <VolumeX className="w-3.5 h-3.5 text-rose-600" />
                                        ) : (
                                          <Volume2 className="w-3.5 h-3.5" />
                                        )}
                                      </button>
                                    )}

                                    <button
                                      type="button"
                                      onClick={() => handleCopyReply(msg.id, msg.text)}
                                      aria-label={language === 'hi' ? 'उत्तर कॉपी करें' : 'Copy answer'}
                                      className="min-w-[30px] min-h-[28px] px-2 rounded-lg neu-btn text-[11px] font-bold text-slate-700 flex items-center gap-1 cursor-pointer"
                                    >
                                      {copiedMsgId === msg.id ? (
                                        <>
                                          <Check className="w-3.5 h-3.5 text-emerald-700" />
                                          <span className="hidden sm:inline">
                                            {language === 'hi' ? 'कॉपी' : 'Copied'}
                                          </span>
                                        </>
                                      ) : (
                                        <>
                                          <Copy className="w-3.5 h-3.5" />
                                          <span className="hidden sm:inline">
                                            {language === 'hi' ? 'कॉपी' : 'Copy'}
                                          </span>
                                        </>
                                      )}
                                    </button>

                                    {msg.id === lastAssistantId && !isStreaming && (
                                      <button
                                        type="button"
                                        onClick={handleRegenerateLast}
                                        title={language === 'hi' ? 'पुनः उत्तर लिखें' : 'Regenerate'}
                                        aria-label={language === 'hi' ? 'पुनः उत्तर लिखें' : 'Regenerate'}
                                        className="min-w-[30px] min-h-[28px] px-2 rounded-lg neu-btn text-[11px] font-bold text-slate-700 flex items-center gap-1 cursor-pointer"
                                      >
                                        <RefreshCw className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>

                              {msg.text ? (
                                <FormattedAssistantReply text={msg.text} />
                              ) : (
                                <div className="flex items-center gap-2 text-xs font-bold text-emerald-800 py-1">
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                  <span>
                                    {liveStatusLabel ||
                                      (language === 'hi'
                                        ? 'उत्तर तैयार कर रहा है...'
                                        : 'Preparing answer...')}
                                  </span>
                                </div>
                              )}

                              {/* Web Grounding Sources Citations */}
                              {msg.sources && msg.sources.length > 0 && (
                                <div className="pt-2 mt-2 border-t border-slate-300/60 space-y-1.5">
                                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                                    <Globe className="w-3 h-3 text-emerald-700" />
                                    {language === 'hi' ? 'संदर्भ स्रोत' : 'Sources'}
                                  </span>
                                  <div className="flex flex-wrap gap-1.5">
                                    {msg.sources.map((src, idx) => (
                                      <a
                                        key={`${src.url}_${idx}`}
                                        href={src.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/80 hover:bg-white border border-slate-300 text-[11px] font-semibold text-emerald-900 max-w-[220px] truncate"
                                      >
                                        <span className="truncate">{src.title}</span>
                                        <ExternalLink className="w-3 h-3 shrink-0 text-slate-500" />
                                      </a>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {errorMsg && (
                    <div className="rounded-2xl bg-red-50 border border-red-200 p-3.5 flex items-start justify-between gap-3 text-xs text-red-800">
                      <div className="flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                        <span className="font-semibold leading-snug">{errorMsg}</span>
                      </div>
                      {lastFailedPayload && (
                        <button
                          type="button"
                          onClick={() =>
                            handleSendMessage(
                              lastFailedPayload.text,
                              lastFailedPayload.imageDataUrl
                            )
                          }
                          className="min-h-[36px] px-3 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold shrink-0 cursor-pointer"
                        >
                          {language === 'hi' ? 'पुनः प्रयास' : 'Retry'}
                        </button>
                      )}
                    </div>
                  )}

                  <div ref={messagesEndRef} />
                </div>
              )}
            </div>

            {/* Bottom Composer with Mode Toggles & Multiline Auto-Expand */}
            <div className="border-t border-slate-300/70 bg-white/90 backdrop-blur-md px-3 sm:px-5 py-2.5 pb-safe shrink-0 space-y-2">
              {attachedImage && (
                <div className="flex items-center justify-between gap-2 bg-emerald-50 border border-emerald-200 rounded-xl p-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img
                      src={attachedImage}
                      alt={language === 'hi' ? 'चयनित फोटो' : 'Selected crop image'}
                      className="w-11 h-11 rounded-lg object-cover border border-emerald-300 shrink-0"
                    />
                    <span className="text-xs font-bold text-emerald-900 truncate">
                      {language === 'hi'
                        ? 'फोटो संलग्न है — प्रश्न लिखें या सीधे भेजें'
                        : 'Photo attached — type a question or tap Send'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAttachedImage(null)}
                    aria-label={language === 'hi' ? 'फोटो हटाएं' : 'Remove photo'}
                    className="min-w-[36px] min-h-[36px] rounded-lg bg-white border border-slate-200 text-slate-700 flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* Compact Mode Bar (Fast vs Deep Think + Web Search) */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setReasoningMode('fast')}
                    className={`px-2.5 py-1 rounded-lg font-bold flex items-center gap-1 cursor-pointer border transition ${
                      reasoningMode === 'fast'
                        ? 'bg-emerald-900 text-white border-emerald-900'
                        : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <Zap className="w-3 h-3" />
                    <span>{language === 'hi' ? 'फास्ट' : 'Fast'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setReasoningMode('deep')}
                    className={`px-2.5 py-1 rounded-lg font-bold flex items-center gap-1 cursor-pointer border transition ${
                      reasoningMode === 'deep'
                        ? 'bg-amber-600 text-white border-amber-600'
                        : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <Brain className="w-3 h-3" />
                    <span>{language === 'hi' ? 'डीप थिंक' : 'Deep Think'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setWebSearchEnabled((w) => !w)}
                    className={`px-2.5 py-1 rounded-lg font-bold flex items-center gap-1 cursor-pointer border transition ${
                      webSearchEnabled
                        ? 'bg-sky-700 text-white border-sky-700'
                        : 'bg-white text-slate-500 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <Globe className="w-3 h-3" />
                    <span>{language === 'hi' ? 'वेब सर्च' : 'Web Search'}</span>
                  </button>
                </div>

                <span className="hidden sm:inline text-slate-400">
                  {language === 'hi'
                    ? 'Enter भेजें · Shift+Enter नई लाइन'
                    : 'Enter to send · Shift+Enter for new line'}
                </span>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSendMessage();
                }}
                className="flex items-end gap-2"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleSelectImage}
                  className="hidden"
                />

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title={
                    language === 'hi'
                      ? 'फसल या पत्ती की फोटो अपलोड करें'
                      : 'Upload crop or leaf photo'
                  }
                  aria-label={language === 'hi' ? 'फोटो अपलोड करें' : 'Upload crop photo'}
                  className="min-w-[44px] min-h-[44px] rounded-2xl neu-btn text-emerald-900 flex items-center justify-center cursor-pointer shrink-0"
                >
                  <Camera className="w-5 h-5" />
                </button>

                {speechSupported && (
                  <button
                    type="button"
                    onClick={handleToggleVoice}
                    title={
                      language === 'hi'
                        ? 'बोलकर प्रश्न लिखें'
                        : 'Speak your question'
                    }
                    aria-label={language === 'hi' ? 'वॉइस इनपुट' : 'Voice input'}
                    className={`min-w-[44px] min-h-[44px] rounded-2xl flex items-center justify-center cursor-pointer shrink-0 transition ${
                      isListening
                        ? 'bg-red-600 text-white shadow-md'
                        : 'neu-btn text-emerald-900'
                    }`}
                  >
                    {isListening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                  </button>
                )}

                <textarea
                  ref={textareaRef}
                  rows={1}
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSendMessage();
                    }
                  }}
                  placeholder={
                    language === 'hi'
                      ? 'कुछ भी पूछें — फसल, मशीन रेट, MSP, मौसम या सामान्य सलाह...'
                      : 'Ask anything — crops, machine rates, MSP, weather, writing or general advice...'
                  }
                  className="flex-1 min-h-[44px] max-h-[140px] resize-none rounded-2xl neu-inset px-3.5 py-2.5 text-base sm:text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600 leading-snug"
                />

                {isStreaming ? (
                  <button
                    type="button"
                    onClick={stopGeneration}
                    aria-label={language === 'hi' ? 'रोकें' : 'Stop generating'}
                    className="min-w-[48px] min-h-[44px] px-4 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-sm flex items-center justify-center gap-1.5 shadow-md cursor-pointer transition shrink-0"
                  >
                    <Square className="w-4 h-4 fill-current" />
                    <span className="hidden sm:inline">
                      {language === 'hi' ? 'रोकें' : 'Stop'}
                    </span>
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={!inputText.trim() && !attachedImage}
                    aria-label={language === 'hi' ? 'भेजें' : 'Send'}
                    className="min-w-[48px] min-h-[44px] px-4 rounded-2xl bg-emerald-900 hover:bg-emerald-800 disabled:opacity-45 text-white font-extrabold text-sm flex items-center justify-center gap-1.5 shadow-md cursor-pointer transition shrink-0"
                  >
                    <Send className="w-4 h-4" />
                    <span className="hidden sm:inline">
                      {language === 'hi' ? 'भेजें' : 'Ask'}
                    </span>
                  </button>
                )}
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
