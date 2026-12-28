import { Hash, Braces, Binary, Link, KeyRound, Fingerprint, KeySquare, FileDiff, Table, FileText, QrCode, ScanLine, Clock, Calculator, Palette, FilePlus2, Scissors, RotateCw, FileImage, FileX, Stamp, Image, Replace, Minimize2, Maximize2, Eraser, Archive, Lock, Unlock, Crop, Droplet, PenTool, Combine, ShieldCheck, FileCode, FileCode2, FileCog, FileArchive, FolderArchive, Sparkles, ScanFace, Scaling, Aperture, Wand2, PenLine, Shapes, Film, FileVideo, Music, AudioLines, MonitorPlay, Camera, Code2, Database, Keyboard, Contrast, Eye, ScanText, Receipt, Webcam, Mic, Send, Video, Wrench, Compass, Map, Waypoints, ImageDown, ScrollText, Ghost, FileSpreadsheet, BookOpen, FileType2, FileDown, GitCompare, FileOutput, CalendarClock, ClipboardPaste, PlugZap, Regex, Contact, Wallet, Network, Subtitles, Presentation, SquareUser, WholeWord, Percent, Baseline, CaseSensitive, Brush, AppWindow, ListOrdered, FileSignature, Shrink, Cake, Ruler, Timer, Highlighter, Gauge, Speech, Accessibility, Tags, Link2Off, Home, HeartHandshake, Gift, Barcode, Disc3, Sticker, Glasses, HeartPulse, BookCopy, Users, Grip, MailOpen, Scan, Activity, Grid3x3, Apple, Bird, ServerCog, Pilcrow, MonitorSmartphone, Volume2, Monitor, MousePointerClick, ListChecks, Landmark, Hourglass, Globe, Smile, StickyNote, Waves, Music4, ScanBarcode, Brain, ToyBrick, Footprints, Rabbit, ListMusic, Link2, AlarmClock, Scale, Flame, GraduationCap, ArrowDownAZ, Box, ListTree, FileSearch, ListVideo, CalendarRange, Languages, TerminalSquare, FileCheck2, Cpu, CircuitBoard, Smartphone, Type, Container, MonitorUp, FileBadge, Mails, Sigma, Banknote, Coins, BadgePercent, PiggyBank, Mail, Frame, MessageCircle, Dices, MoonStar, Split, Gem, MapPin, Signpost, LockKeyhole, Clapperboard, Store, ChefHat, Tag, Target, School, Sunset, ClipboardCheck, Pencil, TextSelect } from 'lucide-react';
import { Award, ClipboardList, PartyPopper, Quote, Layers, GitFork, KanbanSquare, Crown, Bomb, Spade, Copy } from 'lucide-react';
import { RadioTower, FileDigit, Repeat, ShieldQuestion, AtSign, Megaphone, Route, FileJson2, DatabaseZap, FileLock2, Ratio, MousePointer2, Zap, PencilRuler, AudioWaveform } from 'lucide-react';
import { FastForward, Rewind, Drum, Piano } from 'lucide-react';
import { FlipHorizontal, CircleDashed, Spline, FileSymlink, BookDown } from 'lucide-react';
import { Slice, BarChart3, Divide, Brackets, Variable, LineChart, Cuboid, Sprout } from 'lucide-react';
import { Baby, CalendarHeart, PersonStanding, GlassWater, BedDouble, Medal, Dumbbell } from 'lucide-react';
import { Briefcase, Clock9, Car, Fuel, UtensilsCrossed } from 'lucide-react'; // work, tax and home costs
import type { ToolDef } from '@/types/tool';

export const tools: ToolDef[] = [
  {
    id: 'json-format',
    name: 'JSON Formatter',
    category: 'Dev',
    route: '/tools/json-format',
    keywords: ['json', 'format', 'beautify', 'prettify', 'minify', 'validate', 'lint'],
    icon: Braces,
    summary: 'Format, minify, and validate JSON',
    load: () => import('@/islands/dev/JsonFormat'),
    status: 'stable'
  },
  {
    id: 'base64',
    name: 'Base64 Encode / Decode',
    category: 'Dev',
    route: '/tools/base64',
    keywords: ['base64', 'encode', 'encoder', 'decode', 'decoder', 'btoa', 'atob', 'binary'],
    icon: Binary,
    summary: 'Encode and decode Base64 text',
    load: () => import('@/islands/dev/Base64'),
    status: 'stable'
  },
  {
    id: 'url-encode',
    name: 'URL Encode / Decode',
    category: 'Dev',
    route: '/tools/url-encode',
    keywords: ['url', 'uri', 'encode', 'decode', 'percent', 'escape', 'querystring'],
    icon: Link,
    summary: 'Encode and decode URL components',
    load: () => import('@/islands/dev/UrlEncode'),
    status: 'stable'
  },
  {
    id: 'jwt-decode',
    name: 'JWT Decoder',
    category: 'Dev',
    route: '/tools/jwt-decode',
    keywords: ['jwt', 'json web token', 'decode', 'header', 'payload', 'claims', 'auth'],
    icon: KeyRound,
    summary: 'Decode JWT header and payload (no verification)',
    load: () => import('@/islands/dev/JwtDecode'),
    status: 'stable'
  },
  {
    id: 'uuid-gen',
    name: 'UUID Generator',
    category: 'Dev',
    route: '/tools/uuid-gen',
    keywords: ['uuid', 'guid', 'v4', 'generate', 'random', 'id', 'identifier'],
    icon: Fingerprint,
    summary: 'Generate random UUID v4 identifiers',
    load: () => import('@/islands/dev/UuidGen'),
    status: 'stable'
  },
  {
    id: 'password-gen',
    name: 'Password Generator',
    category: 'Dev',
    route: '/tools/password-gen',
    keywords: ['password', 'passphrase', 'generate', 'random', 'secure', 'strong', 'secret'],
    icon: KeySquare,
    summary: 'Generate strong random passwords',
    load: () => import('@/islands/dev/PasswordGen'),
    status: 'stable'
  },
  {
    id: 'text-diff',
    name: 'Text Diff',
    category: 'Dev',
    route: '/tools/text-diff',
    keywords: ['diff', 'compare', 'text', 'difference', 'changes', 'merge'],
    icon: FileDiff,
    summary: 'Compare two texts line by line',
    load: () => import('@/islands/dev/TextDiff'),
    status: 'stable'
  },
  {
    id: 'json-viewer',
    name: 'JSON Viewer',
    category: 'Dev',
    route: '/tools/json-viewer',
    keywords: ['json viewer', 'json tree', 'tree view', 'collapsible json', 'json explorer', 'json path', 'jsonpath', 'view json', 'large json', 'api response', 'search json', 'jsonl viewer', 'json lines', 'ndjson', 'json5', 'jsonc', 'json with comments', 'har viewer', 'ipynb'],
    icon: ListTree,
    summary: 'Explore JSON, JSON Lines and JSON5 as a collapsible tree — search, copy paths, big files',
    load: () => import('@/islands/dev/JsonViewer'),
    status: 'beta'
  },
  {
    id: 'yaml-viewer',
    name: 'YAML Viewer',
    category: 'Dev',
    route: '/tools/yaml-viewer',
    keywords: ['yaml viewer', 'yml viewer', 'yaml tree', 'view yaml', 'kubernetes yaml', 'docker compose', 'github actions', 'openapi', 'yaml explorer', 'multi document yaml'],
    icon: ListTree,
    summary: 'Explore YAML as a collapsible tree — search, copy paths, multi-document files',
    load: () => import('@/islands/dev/YamlViewer'),
    status: 'beta'
  },
  {
    id: 'toml-viewer',
    name: 'TOML Viewer',
    category: 'Dev',
    route: '/tools/toml-viewer',
    keywords: ['toml viewer', 'toml tree', 'view toml', 'cargo.toml', 'pyproject.toml', 'config viewer', 'toml explorer', 'toml validator'],
    icon: ListTree,
    summary: 'Explore TOML as a collapsible tree — Cargo.toml, pyproject.toml and other configs',
    load: () => import('@/islands/dev/TomlViewer'),
    status: 'beta'
  },
  {
    id: 'json-compare',
    name: 'JSON Deep Compare',
    category: 'Dev',
    route: '/tools/json-compare',
    keywords: ['json', 'compare', 'deep', 'equal', 'diff', 'object', 'structure'],
    icon: Braces,
    summary: 'Deep compare JSON objects ignoring property order',
    load: () => import('@/islands/dev/JsonCompare'),
    status: 'stable'
  },
  {
    id: 'hotkey-test',
    name: 'Hotkey Test',
    category: 'Dev',
    route: '/tools/hotkey-test',
    keywords: ['hotkey', 'shortcut', 'global', 'keyboard', 'test', 'keybinding'],
    icon: Keyboard,
    summary: 'Test global hotkey registration (desktop only)',
    load: () => import('@/islands/dev/HotkeyTest'),
    status: 'beta',
    desktopOnly: true
  },
  {
    id: 'api-client',
    name: 'API Client',
    category: 'Dev',
    route: '/tools/api-client',
    keywords: ['postman', 'insomnia', 'swagger', 'openapi', 'rest', 'http', 'api', 'debug', 'request', 'har', 'export', 'import'],
    icon: PlugZap,
    summary: 'REST API client — import Postman, Insomnia, Swagger or HAR and fire requests in your browser.',
    load: () => import('@/islands/dev/ApiClient'),
    status: 'beta'
  },
  {
    id: 'csv-json',
    name: 'CSV ↔ JSON',
    category: 'Dev',
    route: '/tools/csv-json',
    keywords: ['csv', 'json', 'convert', 'spreadsheet', 'table', 'transform', 'delimiter', 'semicolon', 'pipe', 'tab'],
    icon: Table,
    summary: 'Convert between CSV and JSON (comma, semicolon, tab, pipe)',
    load: () => import('@/islands/dev/CsvJson'),
    status: 'stable'
  },
  {
    id: 'json-yaml',
    name: 'JSON ↔ YAML',
    category: 'Dev',
    route: '/tools/json-yaml',
    keywords: ['json', 'yaml', 'yml', 'convert', 'transform', 'config'],
    icon: FileCode2,
    summary: 'Convert between JSON and YAML',
    load: () => import('@/islands/dev/JsonYaml'),
    status: 'stable'
  },
  {
    id: 'json-xml',
    name: 'JSON ↔ XML',
    category: 'Dev',
    route: '/tools/json-xml',
    keywords: ['json', 'xml', 'convert', 'transform', 'markup'],
    icon: FileCode,
    summary: 'Convert between JSON and XML',
    load: () => import('@/islands/dev/JsonXml'),
    status: 'stable'
  },
  {
    id: 'json-toml',
    name: 'JSON ↔ TOML',
    category: 'Dev',
    route: '/tools/json-toml',
    keywords: ['json', 'toml', 'convert', 'transform', 'config'],
    icon: FileCog,
    summary: 'Convert between JSON and TOML',
    load: () => import('@/islands/dev/JsonToml'),
    status: 'stable'
  },
  {
    id: 'ghost-backup',
    name: 'Ghost Blog Backup',
    category: 'Dev',
    route: '/tools/ghost-backup',
    keywords: ['ghost', 'blog', 'backup', 'export', 'markdown', 'html', 'migrate', 'static site', 'cms', 'convert', 'json'],
    icon: Ghost,
    summary: 'Convert a Ghost export to Markdown or HTML files (ZIP)',
    load: () => import('@/islands/dev/GhostBackup'),
    status: 'beta'
  },
  {
    id: 'compare-lists',
    name: 'Compare Two Lists',
    category: 'Dev',
    route: '/tools/compare-lists',
    keywords: ['compare', 'lists', 'lines', 'diff', 'dedupe', 'duplicate', 'merge', 'union', 'intersection', 'difference', 'subtract', 'common', 'unique', 'set', 'text'],
    icon: GitCompare,
    summary: 'Merge, dedupe, subtract or find common lines between two lists',
    load: () => import('@/islands/dev/CompareLists'),
    status: 'beta'
  },
  {
    id: 'sort-lines',
    name: 'Sort Text Lines',
    category: 'Dev',
    route: '/tools/sort-lines',
    keywords: ['sort lines', 'sort text', 'alphabetize', 'order lines', 'ascending', 'descending', 'reverse lines', 'natural sort', 'sort env', 'sort by key', 'dedupe', 'reorder', 'line sorter'],
    icon: ArrowDownAZ,
    summary: 'Sort lines A→Z, Z→A or reversed — by key, case-insensitive, natural order',
    load: () => import('@/islands/dev/SortLines'),
    status: 'beta'
  },
  {
    id: 'sql-format',
    name: 'SQL Formatter',
    category: 'Dev',
    route: '/tools/sql-format',
    keywords: ['sql', 'format', 'formatter', 'beautify', 'prettify', 'pretty', 'query', 'postgresql', 'mysql', 'sqlite', 'bigquery', 'database'],
    icon: Database,
    summary: 'Format and beautify SQL queries (PostgreSQL, MySQL, and more)',
    load: () => import('@/islands/dev/SqlFormat'),
    status: 'beta'
  },
  {
    id: 'regex-tester',
    name: 'Regex Tester',
    category: 'Dev',
    route: '/tools/regex-tester',
    keywords: ['regex', 'regexp', 'regular expression', 'test', 'match', 'pattern', 'pcre', 'javascript', 'python', 'java', 'go'],
    icon: Regex,
    summary: 'Test regular expressions with live highlighting and per-language code',
    load: () => import('@/islands/dev/RegexTester'),
    status: 'beta'
  },
  {
    id: 'qris-decoder',
    name: 'QRIS Decoder',
    category: 'Dev',
    route: '/tools/qris-decoder',
    keywords: ['qris', 'qr', 'emvco', 'payment', 'decode', 'nmid', 'merchant', 'indonesia', 'tlv'],
    icon: Wallet,
    summary: 'Decode a QRIS payment code — merchant, NMID, city, amount',
    load: () => import('@/islands/dev/QrisDecoder'),
    status: 'beta'
  },
  {
    id: 'hash-text',
    name: 'Hash Text',
    category: 'Dev',
    route: '/tools/hash-text',
    keywords: ['hash', 'text', 'md5', 'sha', 'sha256', 'sha512', 'crc32', 'checksum', 'digest'],
    icon: Hash,
    summary: 'MD5, SHA-1/256/512 and CRC32 hashes of any text',
    load: () => import('@/islands/dev/HashText'),
    status: 'beta'
  },
  {
    id: 'text-encrypt',
    name: 'Text Encryption',
    category: 'Dev',
    route: '/tools/text-encrypt',
    keywords: ['encrypt text', 'text encryption', 'encrypt message', 'aes', 'password encrypt', 'decrypt text', 'secure message', 'encrypt online'],
    icon: Lock,
    summary: 'Encrypt/decrypt a message with a password (AES-256)',
    load: () => import('@/islands/dev/TextEncrypt'),
    status: 'beta'
  },
  {
    id: 'cidr-calculator',
    name: 'CIDR Calculator',
    category: 'Dev',
    route: '/tools/cidr-calculator',
    keywords: ['cidr', 'subnet', 'netmask', 'ip', 'ipv4', 'network', 'broadcast', 'calculator'],
    icon: Network,
    summary: 'IPv4 subnet calculator — network, broadcast, mask, host range',
    load: () => import('@/islands/dev/CidrCalculator'),
    status: 'beta'
  },
  {
    id: 'minifier',
    name: 'HTML/CSS/JS Minifier',
    category: 'Dev',
    route: '/tools/minifier',
    keywords: ['minify', 'minifier', 'html', 'css', 'js', 'javascript', 'compress', 'uglify'],
    icon: Minimize2,
    summary: 'Minify HTML, CSS and JavaScript in your browser',
    load: () => import('@/islands/dev/Minifier'),
    status: 'beta'
  },
  {
    id: 'code-beautify',
    name: 'Code Beautifier',
    category: 'Dev',
    route: '/tools/code-beautify',
    keywords: ['code beautifier', 'code formatter', 'prettier', 'format code', 'beautify javascript', 'beautify css', 'beautify html', 'format json', 'pretty print'],
    icon: Braces,
    summary: 'Format JS, TS, CSS, HTML, JSON, Markdown & YAML with Prettier',
    load: () => import('@/islands/dev/CodeBeautify'),
    status: 'beta'
  },
  {
    id: 'vcard-csv',
    name: 'vCard ↔ CSV',
    category: 'Dev',
    route: '/tools/vcard-csv',
    keywords: ['vcard to csv', 'csv to vcard', 'vcf to csv', 'convert contacts', 'export contacts', 'contacts spreadsheet', 'phone contacts'],
    icon: Contact,
    summary: 'Convert contacts between vCard (.vcf) and CSV',
    load: () => import('@/islands/dev/VcardCsv'),
    status: 'beta'
  },
  {
    id: 'npwp-validator',
    name: 'NPWP Validator',
    category: 'Dev',
    route: '/tools/npwp-validator',
    keywords: ['npwp', 'validasi npwp', 'format npwp', 'cek npwp', 'nomor pokok wajib pajak', 'npwp validator', 'tax id indonesia'],
    icon: Landmark,
    summary: 'Validate and format an Indonesian NPWP (tax ID)',
    load: () => import('@/islands/dev/NpwpTool'),
    status: 'beta'
  },
  {
    id: 'subtitle-editor',
    name: 'Subtitle Editor (SRT/VTT)',
    category: 'Media',
    route: '/tools/subtitle-editor',
    keywords: ['subtitle', 'srt', 'vtt', 'webvtt', 'caption', 'convert', 'retime', 'editor'],
    icon: Subtitles,
    summary: 'Edit, retime and convert SRT and WebVTT subtitles',
    load: () => import('@/islands/media/SubtitleEditor'),
    status: 'beta'
  },
  {
    id: 'voice-recorder',
    name: 'Voice Recorder',
    category: 'Media',
    route: '/tools/voice-recorder',
    keywords: ['voice', 'recorder', 'audio', 'microphone', 'record', 'mic', 'dictaphone'],
    icon: Mic,
    summary: 'Record microphone audio and download it',
    load: () => import('@/islands/media/VoiceRecorder'),
    status: 'beta'
  },
  {
    id: 'white-noise',
    name: 'White Noise & Rain',
    category: 'Media',
    route: '/tools/white-noise',
    keywords: ['white noise', 'pink noise', 'brown noise', 'rain sounds', 'noise generator', 'focus', 'sleep sounds'],
    icon: Waves,
    summary: 'Generate white, pink or brown noise & rain to focus or sleep',
    load: () => import('@/islands/media/WhiteNoise'),
    status: 'beta'
  },
  {
    id: 'ambient-generator',
    name: 'Ambient & Binaural Generator',
    category: 'Media',
    route: '/tools/ambient-generator',
    keywords: ['binaural beats', 'isochronic tones', 'ambient generator', 'focus sounds', 'alpha theta delta', 'meditation sounds'],
    icon: AudioLines,
    summary: 'Generate binaural & isochronic tones with a noise bed',
    load: () => import('@/islands/media/AmbientGenerator'),
    status: 'beta'
  },
  {
    id: 'meditation-session',
    name: 'Meditation Session Generator',
    category: 'Media',
    route: '/tools/meditation-session',
    keywords: ['meditation session', 'binaural beats session', 'layered binaural', 'sleep sounds', 'deep relaxation audio', 'brainwave session', 'focus session generator'],
    icon: Brain,
    summary: 'Layered binaural meditation sessions — play or export WAV/MP3',
    load: () => import('@/islands/media/MeditationSession'),
    status: 'beta'
  },
  {
    id: 'music-player',
    name: 'Music Player',
    category: 'Media',
    route: '/tools/music-player',
    keywords: ['music player', 'mp3 player', 'play local music', 'audio player', 'playlist', 'pemutar musik', 'putar mp3'],
    icon: ListMusic,
    summary: 'Play your own MP3/WAV/FLAC files with a playlist & album art',
    load: () => import('@/islands/media/MusicPlayer'),
    status: 'beta'
  },
  {
    id: 'video-player',
    name: 'Video Player',
    category: 'Media',
    route: '/tools/video-player',
    keywords: ['video player', 'mp4 player', 'play local video', 'subtitle player', 'srt player', 'pemutar video', 'putar mp4'],
    icon: MonitorPlay,
    summary: 'Play local MP4/WebM with subtitles, frame capture & PiP',
    load: () => import('@/islands/media/VideoPlayer'),
    status: 'beta'
  },
  {
    id: 'metronome',
    name: 'Metronome',
    category: 'Media',
    route: '/tools/metronome',
    keywords: ['metronome', 'bpm', 'tempo', 'beat', 'tap tempo', 'time signature', 'practice music'],
    icon: Music4,
    summary: 'A precise metronome with tap tempo & time signatures',
    load: () => import('@/islands/media/Metronome'),
    status: 'beta'
  },
  {
    id: 'tuner',
    name: 'Instrument Tuner',
    category: 'Media',
    route: '/tools/tuner',
    keywords: ['tuner', 'guitar tuner', 'instrument tuner', 'chromatic tuner', 'pitch detector', 'ukulele tuner', 'violin tuner'],
    icon: Gauge,
    summary: 'Tune guitar, ukulele or voice with pitch & cents readout',
    load: () => import('@/islands/media/Tuner'),
    status: 'beta'
  },
  {
    id: 'device-test',
    name: 'Device Test',
    category: 'Testers',
    route: '/tools/device-test',
    keywords: ['device test', 'pre-call check', 'mic camera speaker test', 'test my devices', 'video call check'],
    icon: ListChecks,
    summary: 'Check your mic, camera, speakers, keyboard, mouse & screen',
    load: () => import('@/islands/testers/DeviceTest'),
    status: 'beta'
  },
  {
    id: 'mic-test',
    name: 'Microphone Test',
    category: 'Testers',
    route: '/tools/mic-test',
    keywords: ['mic test', 'microphone test', 'test my mic', 'audio input', 'is my mic working', 'level meter'],
    icon: Mic,
    summary: 'Test your mic with a live waveform, meter and playback',
    load: () => import('@/islands/testers/MicTest'),
    status: 'beta'
  },
  {
    id: 'webcam-test',
    name: 'Webcam Test',
    category: 'Testers',
    route: '/tools/webcam-test',
    keywords: ['webcam test', 'camera test', 'test my camera', 'is my webcam working', 'video preview'],
    icon: Webcam,
    summary: 'Check your webcam picture, framing and resolution',
    load: () => import('@/islands/testers/WebcamTest'),
    status: 'beta'
  },
  {
    id: 'speaker-test',
    name: 'Speaker Test',
    category: 'Testers',
    route: '/tools/speaker-test',
    keywords: ['speaker test', 'headphone test', 'left right channel test', 'audio test', 'stereo test', 'tone generator'],
    icon: Volume2,
    summary: 'Test speakers/headphones — L/R channels, tones & sweep',
    load: () => import('@/islands/testers/SpeakerTest'),
    status: 'beta'
  },
  {
    id: 'keyboard-test',
    name: 'Keyboard Test',
    category: 'Testers',
    route: '/tools/keyboard-test',
    keywords: ['keyboard test', 'key tester', 'dead key', 'stuck key', 'is my keyboard working', 'key press test'],
    icon: Keyboard,
    summary: 'Find a dead or stuck key on a visual keyboard layout',
    load: () => import('@/islands/testers/KeyboardTest'),
    status: 'beta'
  },
  {
    id: 'mouse-test',
    name: 'Mouse Test',
    category: 'Testers',
    route: '/tools/mouse-test',
    keywords: ['mouse test', 'click test', 'double click test', 'double click drift', 'scroll test', 'button test'],
    icon: MousePointerClick,
    summary: 'Test mouse buttons, scroll & double-click drift',
    load: () => import('@/islands/testers/MouseTest'),
    status: 'beta'
  },
  {
    id: 'cps-test',
    name: "Click Speed Test (CPS)",
    category: 'Testers',
    route: '/tools/cps-test',
    keywords: ["cps test", "click speed test", "clicks per second", "click counter", "spacebar test", "spacebar counter", "jitter click", "butterfly click", "kohi click test", "tap speed", "tes klik", "tes cps", "tes kecepatan klik", "tes spasi", "hitung klik"],
    icon: MousePointer2,
    summary: "How many clicks or spacebar hits per second, over 1, 5, 10 or 60 s",
    load: () => import('@/islands/testers/CpsTest'),
    status: 'beta'
  },
  {
    id: 'reaction-test',
    name: "Reaction Time Test",
    category: 'Testers',
    route: '/tools/reaction-test',
    keywords: ["reaction time test", "reaction test", "reflex test", "human benchmark", "reaction speed", "visual reaction", "auditory reaction", "click reaction", "tes reaksi", "tes refleks", "kecepatan reaksi", "waktu reaksi", "uji refleks"],
    icon: Zap,
    summary: "How fast you react to a colour or a sound, median of five rounds",
    load: () => import('@/islands/testers/ReactionTest'),
    status: 'beta'
  },
  {
    id: 'online-ruler',
    name: "Online Ruler (cm & inch)",
    category: 'Testers',
    route: '/tools/online-ruler',
    keywords: ["online ruler", "screen ruler", "ruler cm", "ruler inch", "actual size ruler", "protractor", "angle measure", "measure on screen", "mm ruler", "penggaris online", "penggaris", "mistar online", "penggaris cm", "busur derajat", "ukur sudut", "ukuran asli"],
    icon: PencilRuler,
    summary: "Real-size ruler and protractor on your screen, calibrated with a card or coin",
    load: () => import('@/islands/testers/OnlineRuler'),
    status: 'beta'
  },
  {
    id: 'decibel-meter',
    name: "Decibel Meter",
    category: 'Testers',
    route: '/tools/decibel-meter',
    keywords: ["decibel meter", "sound level meter", "db meter", "noise meter", "measure noise", "loudness", "dba", "spl meter", "noise level", "pengukur desibel", "desibel meter", "sound meter", "ukur kebisingan", "ukur suara", "tingkat kebisingan"],
    icon: AudioWaveform,
    summary: "Estimate how loud it is with your microphone: min, average and max",
    load: () => import('@/islands/testers/DecibelMeter'),
    status: 'beta'
  },
  {
    id: 'compass-level',
    name: "Compass & Spirit Level",
    category: 'Testers',
    route: '/tools/compass-level',
    keywords: ["compass", "online compass", "spirit level", "bubble level", "level tool", "inclinometer", "north", "direction", "tilt", "qibla compass", "kompas", "kompas online", "waterpas", "waterpas online", "arah utara", "kemiringan", "arah kiblat", "kompas kiblat"],
    icon: Compass,
    summary: "Find north and check whether something is level with your phone",
    load: () => import('@/islands/testers/CompassLevel'),
    status: 'beta'
  },
  {
    id: 'screen-test',
    name: 'Dead Pixel Test',
    category: 'Testers',
    route: '/tools/screen-test',
    keywords: ['dead pixel test', 'screen test', 'stuck pixel', 'monitor test', 'display test', 'backlight bleed'],
    icon: Monitor,
    summary: 'Fullscreen colour cycler to spot dead or stuck pixels',
    load: () => import('@/islands/testers/ScreenTest'),
    status: 'beta'
  },
  {
    id: 'esp-flasher',
    name: 'ESP32 / ESP8266 Flasher',
    category: 'Testers',
    route: '/tools/esp-flasher',
    keywords: ['esp32', 'esp8266', 'esptool', 'flash firmware', 'flasher', 'esp flasher', 'serial flasher', 'web serial', 'microcontroller', 'nodemcu', 'firmware bin', 'flash esp32', 'flash esp8266', 'flash firmware esp32', 'upload firmware', 'mikrokontroler', 'flash firmware esp'],
    icon: Cpu,
    summary: 'Flash firmware to an ESP32 or ESP8266 board over USB with esptool',
    load: () => import('@/islands/devices/EspFlasher'),
    needsIsolation: true,
    status: 'beta'
  },
  {
    id: 'arduino-uploader',
    name: 'Arduino Uploader',
    category: 'Testers',
    route: '/tools/arduino-uploader',
    keywords: ['arduino', 'avrdude', 'upload hex', 'hex uploader', 'arduino uno', 'arduino nano', 'arduino mega', 'arduino leonardo', 'flash hex', 'upload sketch', 'web serial', 'atmega328p', 'microcontroller', 'compiled sketch', 'upload sketch arduino', 'unggah sketch', 'unggah hex', 'mikrokontroler', 'papan arduino'],
    icon: CircuitBoard,
    summary: 'Upload a compiled Arduino .hex sketch to an Uno, Nano, Mega or Leonardo with avrdude',
    load: () => import('@/islands/devices/ArduinoUploader'),
    needsIsolation: true,
    status: 'beta'
  },
  {
    id: 'adb-fastboot',
    name: 'Android ADB & Fastboot',
    category: 'Testers',
    route: '/tools/adb-fastboot',
    keywords: ['adb', 'fastboot', 'android', 'adb install', 'install apk', 'sideload apk', 'adb devices', 'adb shell', 'reboot bootloader', 'android debug bridge', 'webusb', 'usb debugging', 'android phone', 'bootloader', 'getprop', 'android tools', 'pasang apk', 'instal apk', 'debugging usb', 'ponsel android', 'hp android'],
    icon: Smartphone,
    summary: 'Run adb and fastboot on an Android phone over USB: list devices, install an APK, reboot',
    load: () => import('@/islands/devices/AdbFastboot'),
    needsIsolation: true,
    status: 'beta'
  },
  {
    id: 'pdf-extract-images',
    name: 'Extract Images from PDF',
    category: 'PDF',
    route: '/tools/pdf-extract-images',
    keywords: ['pdf', 'extract', 'images', 'image', 'pictures', 'embedded', 'export'],
    icon: FileImage,
    summary: 'Pull embedded images out of a PDF',
    load: () => import('@/islands/pdf/PdfExtractImages'),
    status: 'beta'
  },
  {
    id: 'pptx-viewer',
    name: 'PPTX Viewer',
    category: 'Documents',
    route: '/tools/pptx-viewer',
    keywords: ['pptx', 'powerpoint', 'slides', 'presentation', 'viewer', 'open', 'office'],
    icon: Presentation,
    summary: 'Open and read PowerPoint slides in your browser',
    load: () => import('@/islands/documents/PptxViewer'),
    status: 'beta'
  },
  {
    id: 'pptx-to-pdf',
    name: 'PPTX to PDF',
    category: 'Documents',
    route: '/tools/pptx-to-pdf',
    keywords: ['pptx to pdf', 'powerpoint to pdf', 'ppt to pdf', 'convert', 'slides to pdf', 'presentation', 'pptx ke pdf'],
    icon: FileOutput,
    summary: 'Convert PowerPoint slides (.pptx) to a PDF',
    load: () => import('@/islands/documents/PptxToPdf'),
    status: 'beta'
  },
  {
    id: 'doc-viewer',
    name: 'Legacy .doc Viewer',
    category: 'Documents',
    route: '/tools/doc-viewer',
    keywords: ['doc', 'word 97', 'legacy doc', 'old word', 'open doc', 'binary doc', 'msword', 'buka doc', 'word lama'],
    icon: FileText,
    summary: 'Open and read old Word .doc (pre-2007 binary) files',
    load: () => import('@/islands/documents/DocViewer'),
    status: 'beta'
  },
  {
    id: 'gedcom-viewer',
    name: 'GEDCOM Viewer',
    category: 'Documents',
    route: '/tools/gedcom-viewer',
    keywords: ['gedcom', 'ged', 'family tree', 'genealogy', 'ancestry', 'silsilah', 'keluarga', 'family history'],
    icon: Users,
    summary: 'Open and browse a GEDCOM family-tree file privately',
    load: () => import('@/islands/documents/GedcomViewer'),
    status: 'beta'
  },
  {
    id: '3d-viewer',
    name: '3D Model Viewer',
    category: 'Documents',
    route: '/tools/3d-viewer',
    keywords: ['3d', 'viewer', '3d viewer', 'blender', 'blend', 'gltf', 'glb', 'obj', 'stl', 'fbx', 'ply', 'model', 'mesh', '3d print', 'cad', 'lihat model 3d', 'penampil 3d'],
    icon: Box,
    summary: 'View Blender, glTF, OBJ, STL, FBX and PLY 3D models privately',
    load: () => import('@/islands/documents/ModelViewer'),
    status: 'beta'
  },
  {
    id: 'eml-viewer',
    name: 'EML Email Viewer',
    category: 'Documents',
    route: '/tools/eml-viewer',
    keywords: ['eml', 'email viewer', 'open eml', 'outlook', 'message', 'rfc822', 'mail', 'buka eml', 'baca email'],
    icon: MailOpen,
    summary: 'Open and read .eml email files with attachments',
    load: () => import('@/islands/documents/EmlViewer'),
    status: 'beta'
  },
  {
    id: 'dicom-viewer',
    name: 'DICOM Viewer',
    category: 'Documents',
    route: '/tools/dicom-viewer',
    keywords: ['dicom', 'dcm', 'medical image', 'mri', 'ct scan', 'xray', 'x-ray', 'radiology', 'viewer', 'citra medis'],
    icon: Activity,
    summary: 'View DICOM medical images (.dcm) with window/level',
    load: () => import('@/islands/documents/DicomViewer'),
    status: 'beta'
  },
  {
    id: 'iwork-viewer',
    name: 'iWork Viewer (Pages/Numbers/Keynote)',
    category: 'Documents',
    route: '/tools/iwork-viewer',
    keywords: ['iwork', 'pages', 'numbers', 'keynote', 'apple', 'open pages', 'mac document', 'buka pages', 'viewer'],
    icon: FileType2,
    summary: 'Open Apple Pages, Numbers & Keynote files on any device',
    load: () => import('@/islands/documents/IWorkViewer'),
    status: 'beta'
  },
  {
    id: 'nik-decoder',
    name: 'NIK / KTP Decoder',
    category: 'Dev',
    route: '/tools/nik-decoder',
    keywords: ['nik', 'ktp', 'decode', 'validate', 'cek nik', 'indonesia', 'identity', 'birthdate', 'province'],
    icon: SquareUser,
    summary: 'Validate an Indonesian NIK and decode province, birth date & gender',
    load: () => import('@/islands/dev/NikDecoder'),
    status: 'beta'
  },
  {
    id: 'terbilang',
    name: 'Terbilang (Number to Words)',
    category: 'Dev',
    route: '/tools/terbilang',
    keywords: ['terbilang', 'number to words', 'angka', 'kwitansi', 'invoice', 'rupiah', 'spell', 'indonesia'],
    icon: WholeWord,
    summary: 'Convert numbers to Indonesian words for invoices & cheques',
    load: () => import('@/islands/dev/Terbilang'),
    status: 'beta'
  },
  {
    id: 'ppn-pph-calculator',
    name: 'PPN & PPh Calculator',
    category: 'Dev',
    route: '/tools/ppn-pph-calculator',
    keywords: ['ppn', 'pph', 'pajak', 'vat', 'tax', 'invoice', 'faktur', 'withholding', 'indonesia'],
    icon: Percent,
    summary: 'Calculate Indonesian PPN (VAT) and PPh withholding on invoices',
    load: () => import('@/islands/dev/TaxCalculator'),
    status: 'beta'
  },
  {
    id: 'translator',
    name: "Offline Translator (English \u21c4 Indonesian)",
    category: 'Dev',
    route: '/tools/translator',
    keywords: ["translate", "translator", "english to indonesian", "indonesian to english", "terjemahan", "terjemahkan", "translate inggris indonesia", "translate indonesia inggris", "offline translator", "private translation"],
    icon: Languages,
    summary: "Translate English \u21c4 Indonesian on your device \u2014 private, works offline",
    load: () => import('@/islands/dev/Translator'),
    status: 'beta'
  },
  {
    id: 'linux-terminal',
    name: 'Linux Terminal',
    category: 'Dev',
    route: '/tools/linux-terminal',
    keywords: ['linux', 'terminal', 'shell', 'alpine', 'command line', 'cli', 'busybox', 'python', 'online linux', 'linux in browser', 'sandbox', 'terminal linux online', 'coba linux', 'baris perintah'],
    icon: TerminalSquare,
    summary: 'A real Alpine Linux shell that runs in your browser; your files stay on your device',
    load: () => import('@/islands/dev/LinuxTerminal'),
    needsIsolation: true,
    status: 'beta'
  },
  {
    id: 'gpg-tool',
    name: 'PGP Encrypt & Sign',
    category: 'Dev',
    route: '/tools/gpg-tool',
    keywords: ['pgp', 'gpg', 'gnupg', 'openpgp', 'encrypt', 'decrypt', 'sign', 'verify', 'signature', 'clearsign', 'key pair', 'public key', 'private key', 'keygen', 'enkripsi pgp', 'dekripsi', 'tanda tangan digital', 'kunci publik'],
    icon: KeyRound,
    summary: 'Generate PGP keys and encrypt, decrypt, sign and verify with GnuPG',
    load: () => import('@/islands/dev/GpgTool'),
    needsIsolation: true,
    status: 'beta'
  },
  {
    id: 'openssl-tool',
    name: 'SSL Certificate & CSR',
    category: 'Dev',
    route: '/tools/openssl-tool',
    keywords: ['ssl', 'tls', 'openssl', 'certificate', 'csr', 'x509', 'self-signed', 'san', 'decode certificate', 'csr generator', 'private key', 'pem', 'https', 'sertifikat', 'sertifikat ssl', 'buat csr'],
    icon: ShieldCheck,
    summary: 'Create a CSR or self-signed certificate and decode certificates with OpenSSL',
    load: () => import('@/islands/dev/OpensslTool'),
    needsIsolation: true,
    status: 'beta'
  },
  {
    id: 'ssh-keygen',
    name: 'SSH Key Generator',
    category: 'Dev',
    route: '/tools/ssh-keygen',
    keywords: ['ssh', 'ssh key', 'ssh-keygen', 'openssh', 'ed25519', 'rsa', 'ecdsa', 'public key', 'private key', 'key pair', 'github ssh key', 'gitlab', 'authorized_keys', 'id_rsa', 'fingerprint', 'kunci ssh', 'buat kunci ssh', 'kunci publik'],
    icon: KeySquare,
    summary: 'Generate Ed25519, RSA 4096 or ECDSA SSH key pairs with OpenSSH',
    load: () => import('@/islands/dev/SshKeygen'),
    needsIsolation: true,
    status: 'beta'
  },
  {
    id: 'dockerfile-build',
    name: 'Dockerfile Build',
    category: 'Dev',
    route: '/tools/dockerfile-build',
    keywords: ['dockerfile', 'docker build', 'docker image', 'buildah', 'oci', 'container image', 'docker load', 'build image online', 'buat image docker', 'bangun image docker'],
    icon: Container,
    summary: 'Build a Docker image from a Dockerfile in your browser and download it',
    load: () => import('@/islands/dev/DockerfileBuild'),
    needsIsolation: true,
    status: 'beta'
  },
  {
    id: 'word-counter',
    name: 'Word Counter',
    category: 'Dev',
    route: '/tools/word-counter',
    keywords: ['word counter', 'character count', 'count words', 'letters', 'sentences', 'reading time', 'text'],
    icon: Baseline,
    summary: 'Count words, characters, sentences & reading time',
    load: () => import('@/islands/dev/WordCounter'),
    status: 'beta'
  },
  {
    id: 'case-converter',
    name: 'Case Converter',
    category: 'Dev',
    route: '/tools/case-converter',
    keywords: ['case converter', 'uppercase', 'lowercase', 'title case', 'camelcase', 'snake_case', 'kebab-case', 'text'],
    icon: CaseSensitive,
    summary: 'Convert text between UPPER, lower, Title, camel, snake & kebab case',
    load: () => import('@/islands/dev/CaseConverter'),
    status: 'beta'
  },
  {
    id: 'text-cleanup',
    name: 'Text Cleanup',
    category: 'Dev',
    route: '/tools/text-cleanup',
    keywords: ['text cleaner', 'remove line breaks', 'remove blank lines', 'trim', 'strip html', 'remove accents', 'dedupe lines', 'sort lines'],
    icon: Brush,
    summary: 'Clean up text — trim, strip HTML, remove line breaks, dedupe & sort',
    load: () => import('@/islands/dev/TextCleanup'),
    status: 'beta'
  },
  {
    id: 'slugify',
    name: 'Slugify',
    category: 'Dev',
    route: '/tools/slugify',
    keywords: ['slugify', 'slug', 'url slug', 'permalink', 'seo slug', 'kebab', 'url friendly', 'text to slug'],
    icon: Link,
    summary: 'Turn any text or title into a clean, URL-safe slug',
    load: () => import('@/islands/dev/Slugify'),
    status: 'beta'
  },
  {
    id: 'morse-code',
    name: "Morse Code Translator",
    category: 'Dev',
    route: '/tools/morse-code',
    keywords: ["morse code", "morse code translator", "morse to text", "text to morse", "morse decoder", "sos morse", "morse sound", "morse light", "dots and dashes", "cw", "kode morse", "sandi morse", "penerjemah morse", "terjemah morse", "huruf morse", "pramuka"],
    icon: RadioTower,
    summary: "Text to Morse code and back, with sound, a flashing light and a WAV file",
    load: () => import('@/islands/dev/MorseCode'),
    status: 'beta'
  },
  {
    id: 'text-to-binary',
    name: "Text to Binary, Hex & Cipher",
    category: 'Dev',
    route: '/tools/text-to-binary',
    keywords: ["text to binary", "binary to text", "text to hex", "hex to text", "ascii to binary", "binary translator", "octal", "decimal", "ascii", "utf-8", "caesar cipher", "rot13", "vigenere", "atbash", "cipher", "decode cipher", "teks ke biner", "biner ke teks", "hex ke teks", "kode biner", "sandi caesar", "sandi vigenere", "kriptografi", "penerjemah biner"],
    icon: FileDigit,
    summary: "Text to binary, hex, octal and decimal and back, plus Caesar, ROT13, Vigenère and Atbash",
    load: () => import('@/islands/dev/TextToBinary'),
    status: 'beta'
  },
  {
    id: 'text-repeater',
    name: "Text Repeater",
    category: 'Dev',
    route: '/tools/text-repeater',
    keywords: ["text repeater", "repeat text", "repeat emoji", "copy text many times", "message repeater", "blank character", "invisible character", "empty character", "invisible text", "zero width space", "blank message whatsapp", "pengulang teks", "teks berulang", "ulang teks", "spam teks", "karakter kosong", "teks kosong", "pesan kosong whatsapp", "nama kosong", "spasi kosong", "karakter tak terlihat"],
    icon: Repeat,
    summary: "Repeat text or emoji as many times as you want, and copy blank characters",
    load: () => import('@/islands/dev/TextRepeater'),
    status: 'beta'
  },
  {
    id: 'password-strength',
    name: "Password Strength Checker",
    category: 'Dev',
    route: '/tools/password-strength',
    keywords: ["password strength", "password strength checker", "password checker", "how strong is my password", "test password", "password meter", "time to crack password", "secure password", "password entropy", "cek password", "kekuatan password", "kekuatan kata sandi", "cek kata sandi", "uji password", "password aman"],
    icon: ShieldQuestion,
    summary: "See how strong a password is, how long it takes to crack and why. Never sent anywhere",
    load: () => import('@/islands/dev/PasswordStrength'),
    status: 'beta'
  },
  {
    id: 'username-generator',
    name: "Username & Random Name Generator",
    category: 'Dev',
    route: '/tools/username-generator',
    keywords: ["username generator", "username ideas", "random username", "instagram username", "tiktok username", "gamertag", "nickname generator", "random name generator", "name generator", "fake name", "indonesian names", "nama acak", "username keren", "username instagram", "username aesthetic", "ide username", "nama random", "generator nama", "nama karakter", "nama pengguna"],
    icon: AtSign,
    summary: "Username ideas from random words or your name, and random Indonesian and English names",
    load: () => import('@/islands/dev/UsernameGenerator'),
    status: 'beta'
  },
  {
    id: 'meta-tag-generator',
    name: "Meta Tag & Open Graph Generator",
    category: 'Dev',
    route: '/tools/meta-tag-generator',
    keywords: ["meta tag generator", "open graph generator", "og image", "og tags", "link preview", "whatsapp preview", "twitter card", "seo tags", "google snippet preview", "serp preview", "robots.txt generator", "sitemap generator", "sitemap.xml", "noindex", "block ai crawlers", "pembuat meta tag", "meta tag", "meta description", "pratinjau link", "preview link whatsapp", "buat robots.txt", "buat sitemap", "seo"],
    icon: Megaphone,
    summary: "Meta and Open Graph tags with Google, WhatsApp and X previews, plus robots.txt and sitemap.xml",
    load: () => import('@/islands/dev/MetaTagGenerator'),
    status: 'beta'
  },
  {
    id: 'utm-builder',
    name: "UTM Link Builder",
    category: 'Dev',
    route: '/tools/utm-builder',
    keywords: ["utm builder", "utm generator", "utm link", "campaign url builder", "utm_source", "utm_medium", "utm_campaign", "google analytics", "ga4", "tracking link", "campaign link", "bulk utm", "utm qr code", "buat link utm", "link utm", "link kampanye", "link iklan", "lacak link", "link promo"],
    icon: Route,
    summary: "Campaign links with UTM tags for many pages and channels at once, with QR codes and saved settings",
    load: () => import('@/islands/dev/UtmBuilder'),
    status: 'beta'
  },
  {
    id: 'json-to-code',
    name: "JSON to TypeScript, Go, Python…",
    category: 'Dev',
    route: '/tools/json-to-code',
    keywords: ["json to typescript", "json to go", "json to go struct", "json to python", "json to pydantic", "json to dataclass", "json to rust", "json to kotlin", "json to c#", "json to csharp", "json to code", "typescript interface", "type generator", "quicktype", "struct generator", "json ke typescript", "json ke go", "json ke python", "ubah json ke kode", "generate interface", "generate struct"],
    icon: FileJson2,
    summary: "Types from a JSON sample: TypeScript, Go, Python, Rust, Kotlin and C#",
    load: () => import('@/islands/dev/JsonToCode'),
    status: 'beta'
  },
  {
    id: 'fake-data-generator',
    name: "Fake Data Generator",
    category: 'Dev',
    route: '/tools/fake-data-generator',
    keywords: ["fake data generator", "dummy data", "mock data", "test data", "sample data", "random data", "csv generator", "sql insert generator", "json mock", "seed data", "faker", "indonesian names", "data dummy", "data palsu", "data contoh", "data acak", "data testing", "contoh data csv", "generator data", "dummy excel"],
    icon: DatabaseZap,
    summary: "Made-up names, addresses, orders and numbers as CSV, JSON or SQL",
    load: () => import('@/islands/dev/FakeDataGenerator'),
    status: 'beta'
  },
  {
    id: 'html-viewer',
    name: "HTML Viewer & Live Editor",
    category: 'Dev',
    route: '/tools/html-viewer',
    keywords: ["html viewer", "html editor", "live html editor", "html preview", "online html editor", "html css js", "run html", "html runner", "css editor", "javascript playground", "codepen", "jsfiddle", "html tester", "console", "html viewer online", "jalankan html", "editor html", "lihat html", "buka file html", "coba kode html"],
    icon: AppWindow,
    summary: "Write HTML, CSS and JavaScript and see the page live, with a console",
    load: () => import('@/islands/dev/HtmlViewer'),
    status: 'beta'
  },
  {
    id: 'chmod-calculator',
    name: "Chmod Calculator",
    category: 'Dev',
    route: '/tools/chmod-calculator',
    keywords: ["chmod", "chmod calculator", "file permissions", "linux permissions", "unix permissions", "755", "644", "777", "rwx", "octal permissions", "setuid", "sticky bit", "umask", "izin file", "hak akses file", "kalkulator chmod", "permission linux", "chmod folder"],
    icon: FileLock2,
    summary: "Linux file permissions in octal, rwx and commands, in plain words",
    load: () => import('@/islands/dev/ChmodCalculator'),
    status: 'beta'
  },
  {
    id: 'aspect-ratio-calculator',
    name: "Aspect Ratio & PPI Calculator",
    category: 'Calculators',
    route: '/tools/aspect-ratio-calculator',
    keywords: ["aspect ratio calculator", "aspect ratio", "16:9", "9:16", "4:5", "ppi calculator", "pixel density", "dpi", "screen size", "resolution calculator", "resize calculator", "letterbox", "dot pitch", "rasio aspek", "kalkulator rasio", "ukuran layar", "kerapatan piksel", "rasio gambar", "rasio video"],
    icon: Ratio,
    summary: "Aspect ratio, matching sizes, letterbox bars and screen PPI",
    load: () => import('@/islands/dev/AspectRatioCalculator'),
    status: 'beta'
  },
  {
    id: 'http-status',
    name: 'HTTP Status Codes',
    category: 'Dev',
    route: '/tools/http-status',
    keywords: ['http status code', '404', '422', '500', '301', 'status code lookup', 'response code', 'rest api'],
    icon: ServerCog,
    summary: 'Look up any HTTP status code — number, class or name',
    load: () => import('@/islands/dev/HttpStatus'),
    status: 'beta'
  },
  {
    id: 'mime-lookup',
    name: 'MIME Type Lookup',
    category: 'Dev',
    route: '/tools/mime-lookup',
    keywords: ['mime type', 'content type', 'media type', 'file extension', 'mime lookup', 'application/json', 'image/png'],
    icon: FileType2,
    summary: 'Find the MIME type for a file extension (and vice versa)',
    load: () => import('@/islands/dev/MimeLookup'),
    status: 'beta'
  },
  {
    id: 'lorem-ipsum',
    name: 'Lorem Ipsum Generator',
    category: 'Dev',
    route: '/tools/lorem-ipsum',
    keywords: ['lorem ipsum', 'placeholder text', 'dummy text', 'filler text', 'paragraphs', 'mockup text', 'lipsum'],
    icon: Pilcrow,
    summary: 'Generate placeholder Lorem Ipsum by paragraph, sentence or word',
    load: () => import('@/islands/dev/LoremIpsum'),
    status: 'beta'
  },
  {
    id: 'fancy-text',
    name: 'Fancy Text Generator',
    category: 'Dev',
    route: '/tools/fancy-text',
    keywords: ['fancy text', 'unicode text', 'bold text generator', 'italic text', 'font generator', 'cool text', 'instagram fonts', 'stylish text'],
    icon: Sparkles,
    summary: 'Turn text into fancy Unicode styles for bios and posts',
    load: () => import('@/islands/dev/FancyText'),
    status: 'beta'
  },
  {
    id: 'image-to-base64',
    name: 'Image to Base64',
    category: 'Dev',
    route: '/tools/image-to-base64',
    keywords: ['image to base64', 'base64 image', 'data uri', 'data url', 'encode image', 'inline image css', 'png to base64', 'svg to base64'],
    icon: FileImage,
    summary: 'Convert an image to a Base64 data URI for CSS/HTML',
    load: () => import('@/islands/dev/ImageBase64'),
    status: 'beta'
  },
  {
    id: 'css-generator',
    name: 'CSS Generator',
    category: 'Dev',
    route: '/tools/css-generator',
    keywords: ['css generator', 'gradient generator', 'box shadow generator', 'border radius', 'css gradient', 'linear gradient', 'radial gradient'],
    icon: Brush,
    summary: 'Generate gradient, box-shadow & border-radius CSS with a preview',
    load: () => import('@/islands/dev/CssGenerator'),
    status: 'beta'
  },
  {
    id: 'html-markdown',
    name: 'HTML ↔ Markdown',
    category: 'Dev',
    route: '/tools/html-markdown',
    keywords: ['html to markdown', 'markdown to html', 'convert markdown', 'md to html', 'html to md', 'turndown', 'markdown converter'],
    icon: FileCode2,
    summary: 'Convert between HTML and Markdown, both ways',
    load: () => import('@/islands/dev/HtmlMarkdown'),
    status: 'beta'
  },
  {
    id: 'browser-info',
    name: 'What Is My Browser',
    category: 'Dev',
    route: '/tools/browser-info',
    keywords: ['my user agent', 'what is my browser', 'screen size', 'viewport size', 'browser info', 'my resolution', 'device info'],
    icon: MonitorSmartphone,
    summary: 'See your user agent, browser, screen & viewport size and more',
    load: () => import('@/islands/dev/BrowserInfo'),
    status: 'beta'
  },
  {
    id: 'emoji-picker',
    name: 'Emoji & Symbol Picker',
    category: 'Dev',
    route: '/tools/emoji-picker',
    keywords: ['emoji picker', 'special characters', 'symbols', 'em dash', 'degree symbol', 'copy emoji', 'unicode', 'currency symbols'],
    icon: Smile,
    summary: 'Search and copy emoji & special characters (—, °, ±, €, ⌘)',
    load: () => import('@/islands/dev/EmojiPicker'),
    status: 'beta'
  },
  {
    id: 'roman-numerals',
    name: 'Roman Numeral Converter',
    category: 'Calculators',
    route: '/tools/roman-numerals',
    keywords: ['roman numerals', 'roman numeral converter', 'number to roman', 'roman to number', 'MMXXVI', 'date in roman'],
    icon: Landmark,
    summary: 'Convert numbers to Roman numerals and back (1–3999)',
    load: () => import('@/islands/calculators/RomanNumeral'),
    status: 'beta'
  },
  {
    id: 'percentage-calculator',
    perVisit: true,
    name: 'Percentage Calculator',
    category: 'Calculators',
    route: '/tools/percentage-calculator',
    keywords: ['percentage calculator', 'tip calculator', 'discount calculator', 'percent off', 'percent change', 'split the bill'],
    icon: Percent,
    summary: 'Percentages, tips and discounts — split a bill, % off & change',
    load: () => import('@/islands/calculators/PercentageCalc'),
    status: 'beta'
  },
  {
    id: 'countdown',
    name: 'Countdown Timer',
    category: 'Calculators',
    route: '/tools/countdown',
    keywords: ['countdown', 'days until', 'days until date', 'countdown timer', 'deadline', 'time until', 'date difference'],
    icon: Hourglass,
    summary: 'Count down to a date — days, hours, minutes & seconds left',
    load: () => import('@/islands/calculators/Countdown'),
    status: 'beta'
  },
  {
    id: 'timer-stopwatch',
    name: 'Stopwatch, Timer & Alarm',
    category: 'Calculators',
    route: '/tools/timer-stopwatch',
    keywords: ['stopwatch', 'online stopwatch', 'timer', 'online timer', 'countdown timer', 'alarm clock', 'online alarm', 'set a timer', 'kitchen timer', 'lap timer'],
    icon: AlarmClock,
    summary: 'Online stopwatch, countdown timer and alarm clock',
    load: () => import('@/islands/calculators/TimerHub'),
    status: 'beta'
  },
  {
    id: 'timezone-converter',
    name: 'Time Zone Converter',
    category: 'Calculators',
    route: '/tools/timezone-converter',
    keywords: ['timezone converter', 'time zone converter', 'meeting planner', 'world clock', 'time difference', 'convert time'],
    icon: Globe,
    summary: 'Convert times across zones & plan meetings across regions',
    load: () => import('@/islands/calculators/TimezoneConverter'),
    status: 'beta'
  },
  {
    id: 'clock',
    perVisit: true,
    name: 'Digital Clock',
    category: 'Calculators',
    route: '/tools/clock',
    keywords: ['clock', 'digital clock', 'online clock', 'live clock', 'current time', 'what time is it', 'real time clock', 'time with seconds', 'milliseconds', 'microseconds', 'time now'],
    icon: Clock,
    summary: 'Live current time with seconds, milliseconds and a timezone picker',
    load: () => import('@/islands/calculators/Clock'),
    status: 'beta'
  },
  {
    id: 'favicon-generator',
    name: 'Favicon Generator',
    category: 'Image',
    route: '/tools/favicon-generator',
    keywords: ['favicon', 'generator', 'ico', 'apple touch icon', 'manifest', 'website icon', 'png'],
    icon: AppWindow,
    summary: 'Turn an image into a favicon set (ICO, PNGs, manifest)',
    load: () => import('@/islands/image/FaviconGenerator'),
    status: 'beta'
  },
  {
    id: 'compress-to-size',
    name: 'Compress to Size',
    category: 'Files',
    route: '/tools/compress-to-size',
    keywords: ['compress', 'reduce file size', 'target size', 'compress jpg to 100kb', 'compress pdf', 'kompres pdf', 'kompres foto', 'compress image', 'kb', 'mb', 'shrink'],
    icon: Shrink,
    summary: 'Compress an image or PDF to a target file size (e.g. 100 KB)',
    load: () => import('@/islands/files/CompressToSize'),
    status: 'beta'
  },
  {
    id: 'emergency-medical-card',
    name: 'Emergency Medical Card',
    category: 'Files',
    route: '/tools/emergency-medical-card',
    keywords: ['emergency', 'medical card', 'ice', 'in case of emergency', 'allergies', 'blood type', 'medical id', 'kartu medis', 'darurat', 'qr'],
    icon: HeartPulse,
    summary: 'Make a printable emergency medical card with a QR code',
    load: () => import('@/islands/dev/EmergencyCard'),
    status: 'beta'
  },
  {
    id: 'age-calculator',
    name: 'Age & Weton Calculator',
    category: 'Calculators',
    route: '/tools/age-calculator',
    keywords: ['age calculator', 'how old am i', 'date of birth', 'weton', 'neptu', 'kalkulator usia', 'hitung umur', 'weton jawa', 'birthday', 'ulang tahun'],
    icon: Cake,
    summary: 'Work out an exact age plus your Javanese weton and neptu',
    load: () => import('@/islands/calculators/AgeWeton'),
    status: 'beta'
  },
  {
    id: 'unit-converter',
    name: 'Unit Converter',
    category: 'Calculators',
    route: '/tools/unit-converter',
    keywords: ['unit converter', 'convert units', 'length', 'weight', 'temperature', 'celsius fahrenheit', 'km to miles', 'kg to lb', 'konversi satuan', 'metric imperial'],
    icon: Ruler,
    summary: 'Convert length, mass, temperature, volume, speed and more',
    load: () => import('@/islands/calculators/UnitConverter'),
    status: 'beta'
  },
  {
    id: 'pomodoro-timer',
    name: 'Pomodoro Timer',
    category: 'Calculators',
    route: '/tools/pomodoro-timer',
    keywords: ['pomodoro', 'timer', 'focus timer', 'productivity', 'countdown', 'study timer', 'work break', 'timer pomodoro', 'fokus'],
    icon: Timer,
    summary: 'A configurable Pomodoro focus timer with breaks',
    load: () => import('@/islands/calculators/TimerPomodoro'),
    status: 'beta'
  },
  {
    id: 'typing-test',
    perVisit: true,
    name: 'Typing Speed Test',
    category: 'Calculators',
    route: '/tools/typing-test',
    keywords: ['typing test', 'typing speed', 'wpm', 'words per minute', 'typing accuracy', 'tes mengetik', 'kecepatan mengetik', 'keyboard'],
    icon: Gauge,
    summary: 'Measure your typing speed (WPM) and accuracy',
    load: () => import('@/islands/calculators/TypingTest'),
    status: 'beta'
  },
  {
    id: 'tes-kraepelin',
    name: 'Kraepelin & Pauli Test Practice',
    category: 'Calculators',
    route: '/tools/tes-kraepelin',
    keywords: ['tes kraepelin', 'latihan tes kraepelin', 'tes pauli', 'latihan tes pauli', 'kraepelin test', 'pauli test', 'psikotes', 'tes koran', 'psychotest practice', 'concentration test', 'tes konsentrasi', 'panker tianker janker hanker'],
    icon: Sigma,
    summary: 'Practise the Kraepelin and Pauli addition tests with timed columns and a results chart',
    load: () => import('@/islands/calculators/TesKraepelin'),
    status: 'beta'
  },
  {
    id: 'bmi-calculator',
    name: 'BMI Calculator',
    category: 'Calculators',
    route: '/tools/bmi-calculator',
    keywords: ['bmi calculator', 'body mass index', 'bmi', 'healthy weight', 'kalkulator bmi', 'indeks massa tubuh', 'metric', 'imperial'],
    icon: Scale,
    summary: 'Calculate your Body Mass Index and healthy weight range',
    load: () => import('@/islands/calculators/BmiCalculator'),
    status: 'beta'
  },
  {
    id: 'tdee-calculator',
    name: 'Calorie / TDEE Calculator',
    category: 'Calculators',
    route: '/tools/tdee-calculator',
    keywords: ['tdee calculator', 'calorie calculator', 'bmr calculator', 'maintenance calories', 'mifflin st jeor', 'kalkulator kalori', 'kebutuhan kalori', 'macro'],
    icon: Flame,
    summary: 'Estimate daily calories (BMR & TDEE) for your goals',
    load: () => import('@/islands/calculators/TdeeCalculator'),
    status: 'beta'
  },
  {
    id: 'due-date-calculator',
    name: "Pregnancy Due Date Calculator",
    category: 'Calculators',
    route: '/tools/due-date-calculator',
    keywords: ["due date calculator", "pregnancy calculator", "how many weeks pregnant am i", "gestational age", "naegele", "ivf due date", "conception date", "trimester", "edd", "hpl", "kalkulator hpl", "hari perkiraan lahir", "hpht", "usia kehamilan", "kalkulator kehamilan", "hitung usia kandungan", "taksiran persalinan"],
    icon: Baby,
    summary: "Estimate your due date and how many weeks pregnant you are today",
    load: () => import('@/islands/calculators/DueDateCalculator'),
    status: 'beta'
  },
  {
    id: 'ovulation-calculator',
    name: "Ovulation & Fertile Window Calculator",
    category: 'Calculators',
    route: '/tools/ovulation-calculator',
    keywords: ["ovulation calculator", "fertile window", "fertility calculator", "period calculator", "period tracker", "menstrual cycle", "when do i ovulate", "trying to conceive", "next period", "masa subur", "kalkulator masa subur", "kalender masa subur", "hitung masa subur", "ovulasi", "siklus haid", "kalender haid", "menstruasi", "jadwal haid", "program hamil", "promil"],
    icon: CalendarHeart,
    summary: "See your fertile days, ovulation and next periods for six cycles",
    load: () => import('@/islands/calculators/OvulationCalculator'),
    status: 'beta'
  },
  {
    id: 'body-fat-calculator',
    name: "Body Fat & Ideal Weight Calculator",
    category: 'Calculators',
    route: '/tools/body-fat-calculator',
    keywords: ["body fat calculator", "body fat percentage", "ideal weight calculator", "navy body fat", "ideal body weight", "waist to height ratio", "lean body mass", "devine", "robinson", "broca", "healthy weight", "kalkulator lemak tubuh", "persentase lemak tubuh", "berat badan ideal", "kalkulator berat badan ideal", "rumus broca", "lingkar perut", "lingkar pinggang", "berat ideal"],
    icon: PersonStanding,
    summary: "Body fat with a tape measure, plus healthy weight for your height",
    load: () => import('@/islands/calculators/BodyFatCalculator'),
    status: 'beta'
  },
  {
    id: 'water-intake-calculator',
    name: "Water Intake Calculator",
    category: 'Calculators',
    route: '/tools/water-intake-calculator',
    keywords: ["water intake calculator", "how much water should i drink", "daily water intake", "hydration calculator", "water per day", "drink water", "glasses of water", "kebutuhan air minum", "kebutuhan cairan", "kalkulator air minum", "berapa liter air per hari", "8 gelas sehari", "minum air putih", "akg air", "hidrasi"],
    icon: GlassWater,
    summary: "How much water to drink a day, in litres and glasses",
    load: () => import('@/islands/calculators/WaterIntakeCalculator'),
    status: 'beta'
  },
  {
    id: 'sleep-calculator',
    name: "Sleep Calculator",
    category: 'Calculators',
    route: '/tools/sleep-calculator',
    keywords: ["sleep calculator", "bedtime calculator", "wake up time", "sleep cycle calculator", "90 minute sleep", "when should i go to bed", "how much sleep do i need", "sleep by age", "kalkulator tidur", "jam tidur", "kalkulator jam tidur", "siklus tidur", "jam bangun", "waktu tidur ideal", "berapa jam tidur", "kebutuhan tidur menurut usia"],
    icon: BedDouble,
    summary: "Best bedtime or wake-up time in 90-minute sleep cycles",
    load: () => import('@/islands/calculators/SleepCalculator'),
    status: 'beta'
  },
  {
    id: 'pace-calculator',
    name: "Running Pace Calculator",
    category: 'Calculators',
    route: '/tools/pace-calculator',
    keywords: ["pace calculator", "running pace calculator", "marathon pace", "half marathon pace", "5k pace", "10k pace", "race time predictor", "running splits", "min per km", "min per mile", "treadmill speed", "negative split", "kalkulator pace", "pace lari", "hitung pace", "kalkulator lari", "waktu finis", "kecepatan lari", "kecepatan treadmill", "lari marathon", "prediksi waktu lomba"],
    icon: Medal,
    summary: "Pace, finish time or distance, with splits and race predictions",
    load: () => import('@/islands/calculators/PaceCalculator'),
    status: 'beta'
  },
  {
    id: 'time-calculator',
    name: "Time Calculator & Timesheet",
    category: 'Calculators',
    route: '/tools/time-calculator',
    keywords: ["time calculator", "add time", "subtract time", "hours calculator", "work hours calculator", "timesheet calculator", "time card calculator", "hours between two times", "time duration", "decimal hours", "hours and minutes", "overnight shift", "kalkulator waktu", "kalkulator jam", "hitung jam kerja", "jam kerja", "selisih jam", "menghitung durasi", "jam desimal", "lembur", "shift malam", "timesheet", "upah per jam"],
    icon: Clock,
    summary: "Add or subtract time, find hours between two times, total a work week",
    load: () => import('@/islands/calculators/TimeCalculator'),
    status: 'beta'
  },
  {
    id: 'calories-burned-calculator',
    name: "Calories Burned Calculator",
    category: 'Calculators',
    route: '/tools/calories-burned-calculator',
    keywords: ["calories burned calculator", "calorie burn calculator", "exercise calories", "calories burned walking", "calories burned running", "calories burned cycling", "met calculator", "met values", "swimming calories", "jump rope calories", "kalori terbakar", "kalkulator kalori terbakar", "pembakaran kalori", "kalori olahraga", "kalori jalan kaki", "kalori lari", "kalori badminton", "kalori lompat tali", "kalori renang", "bakar kalori"],
    icon: Dumbbell,
    summary: "Calories burned by 70 sports, exercises and chores at your weight",
    load: () => import('@/islands/calculators/CaloriesBurnedCalculator'),
    status: 'beta'
  },
  {
    id: 'cpns-skd-simulator',
    name: "CPNS SKD Practice Test",
    category: 'Calculators',
    route: '/tools/cpns-skd-simulator',
    keywords: ["cpns", "simulasi cpns", "simulasi skd", "simulasi cat cpns", "skd", "cat bkn", "twk", "tiu", "tkp", "soal cpns", "latihan soal cpns", "tryout cpns", "nilai ambang batas", "passing grade cpns", "soal twk", "soal tiu", "soal tkp", "civil service test"],
    icon: ClipboardCheck,
    summary: "110 practice questions in 100 minutes, scored against the 2026 passing grades",
    load: () => import('@/islands/calculators/CpnsSkd'),
    status: 'beta'
  },
  {
    id: 'snbp-rapor-calculator',
    name: "SNBP Report Card Calculator",
    category: 'Calculators',
    route: '/tools/snbp-rapor-calculator',
    keywords: ["snbp", "snbp 2027", "kalkulator snbp", "nilai rapor", "rata-rata rapor", "hitung rata rata rapor", "kuota snbp", "siswa eligible", "eligible snbp", "kuota sekolah", "akreditasi", "e-rapor", "pdss", "tka", "jadwal snbp 2027", "snpmb", "report card average", "ptn"],
    icon: School,
    summary: "Report card averages per semester and subject, plus the SNBP 2027 school quota",
    load: () => import('@/islands/calculators/SnbpRapor'),
    status: 'beta'
  },
  {
    id: 'grade-calculator',
    name: "Grade Calculator",
    category: 'Calculators',
    route: '/tools/grade-calculator',
    keywords: ["grade calculator", "final grade calculator", "weighted grade", "what do i need on my final", "grade needed", "letter grade", "kalkulator nilai", "nilai akhir", "hitung nilai akhir", "nilai uas", "nilai uts", "bobot nilai", "nilai huruf", "tugas uts uas", "nilai kuliah"],
    icon: Target,
    summary: "Work out your weighted grade and the score you need on the final",
    load: () => import('@/islands/calculators/GradeCalculator'),
    status: 'beta'
  },
  {
    id: 'gpa-calculator',
    name: 'GPA Calculator',
    category: 'Calculators',
    route: '/tools/gpa-calculator',
    keywords: ['gpa calculator', 'grade point average', 'college gpa', 'weighted gpa', '4.0 scale', 'kalkulator ipk', 'nilai', 'sks'],
    icon: GraduationCap,
    summary: 'Compute your weighted GPA on a 4.0 scale',
    load: () => import('@/islands/calculators/GpaCalculator'),
    status: 'beta'
  },
  {
    id: 'date-duration',
    perVisit: true,
    name: 'Date Duration Calculator',
    category: 'Calculators',
    route: '/tools/date-duration',
    keywords: ['date duration', 'days between dates', 'date difference', 'add days to date', 'working days', 'business days', 'selisih tanggal', 'hitung hari'],
    icon: CalendarClock,
    summary: 'Days between two dates, or add/subtract days',
    load: () => import('@/islands/calculators/DateDuration'),
    status: 'beta'
  },
  {
    id: 'scientific-calculator',
    name: 'Scientific Calculator',
    category: 'Calculators',
    route: '/tools/scientific-calculator',
    keywords: ['scientific calculator', 'calculator', 'trigonometry', 'sin cos tan', 'logarithm', 'square root', 'exponent', 'kalkulator ilmiah'],
    icon: Calculator,
    summary: 'Scientific calculator with functions, powers & constants',
    load: () => import('@/islands/calculators/ScientificCalc'),
    status: 'beta'
  },
  {
    id: 'fraction-calculator',
    name: "Fraction Calculator",
    category: 'Calculators',
    route: '/tools/fraction-calculator',
    keywords: ["fraction calculator", "mixed number calculator", "simplify fractions", "adding fractions", "dividing fractions", "compare fractions", "decimal to fraction", "fraction to decimal", "repeating decimal", "kalkulator pecahan", "hitung pecahan", "pecahan campuran", "penjumlahan pecahan", "perkalian pecahan", "pembagian pecahan", "sederhanakan pecahan", "desimal ke pecahan", "pecahan ke desimal"],
    icon: Slice,
    summary: "Add, subtract, multiply, divide, simplify and compare fractions with steps",
    load: () => import('@/islands/calculators/FractionCalculator'),
    status: 'beta'
  },
  {
    id: 'statistics-calculator',
    name: "Average & Standard Deviation Calculator",
    category: 'Calculators',
    route: '/tools/statistics-calculator',
    keywords: ["average calculator", "mean median mode", "standard deviation calculator", "variance calculator", "quartile calculator", "statistics calculator", "grouped data", "histogram maker", "frequency table", "kalkulator rata-rata", "hitung rata-rata", "mean median modus", "simpangan baku", "standar deviasi", "varians", "kuartil", "data kelompok", "statistika", "histogram"],
    icon: BarChart3,
    summary: "Mean, median, mode, quartiles and standard deviation, also for grouped data",
    load: () => import('@/islands/calculators/StatisticsCalculator'),
    status: 'beta'
  },
  {
    id: 'gcd-lcm-calculator',
    name: "GCD, LCM & Prime Factor Calculator",
    category: 'Calculators',
    route: '/tools/gcd-lcm-calculator',
    keywords: ["gcd calculator", "lcm calculator", "gcf", "hcf", "greatest common divisor", "greatest common factor", "least common multiple", "prime factorization", "prime number checker", "factor tree", "divisors", "kalkulator fpb", "kalkulator kpk", "fpb dan kpk", "faktor persekutuan terbesar", "kelipatan persekutuan terkecil", "faktor prima", "pohon faktor", "cek bilangan prima", "faktorisasi prima"],
    icon: Divide,
    summary: "Greatest common divisor, least common multiple, prime factors and prime check with steps",
    load: () => import('@/islands/calculators/GcdLcmCalculator'),
    status: 'beta'
  },
  {
    id: 'matrix-calculator',
    name: "Matrix Calculator",
    category: 'Calculators',
    route: '/tools/matrix-calculator',
    keywords: ["matrix calculator", "matrix multiplication", "determinant calculator", "inverse matrix", "rref calculator", "row reduction", "gauss jordan", "matrix rank", "transpose", "linear algebra", "kalkulator matriks", "perkalian matriks", "determinan matriks", "invers matriks", "transpos matriks", "rank matriks", "eliminasi gauss jordan", "operasi baris elementer", "aljabar linear"],
    icon: Brackets,
    summary: "Multiply, add, invert and row-reduce matrices, with determinant, rank and steps",
    load: () => import('@/islands/calculators/MatrixCalculator'),
    status: 'beta'
  },
  {
    id: 'equation-solver',
    name: "Equation Solver (Linear, Quadratic, Systems)",
    category: 'Calculators',
    route: '/tools/equation-solver',
    keywords: ["equation solver", "quadratic equation solver", "quadratic formula calculator", "solve for x", "linear equation", "cubic equation", "system of equations", "simultaneous equations", "discriminant", "complex roots", "kalkulator persamaan", "persamaan kuadrat", "rumus abc", "akar persamaan", "diskriminan", "persamaan linear", "spldv", "spltv", "sistem persamaan linear", "persamaan kubik"],
    icon: Variable,
    summary: "Solve linear, quadratic and cubic equations and systems with exact steps",
    load: () => import('@/islands/calculators/EquationSolver'),
    status: 'beta'
  },
  {
    id: 'graphing-calculator',
    name: "Graphing Calculator",
    category: 'Calculators',
    route: '/tools/graphing-calculator',
    keywords: ["graphing calculator", "function plotter", "plot a function", "graph maker math", "y = f(x)", "parabola graph", "trigonometric graph", "find roots", "intersection of graphs", "kalkulator grafik", "grafik fungsi", "menggambar grafik fungsi", "grafik fungsi kuadrat", "grafik trigonometri", "parabola", "titik potong", "grafik persamaan", "plot fungsi"],
    icon: LineChart,
    summary: "Plot functions, trace values, find roots and crossings, export PNG or SVG",
    load: () => import('@/islands/calculators/GraphingCalculator'),
    status: 'beta'
  },
  {
    id: 'area-volume-calculator',
    name: "Area & Volume Calculator",
    category: 'Calculators',
    route: '/tools/area-volume-calculator',
    keywords: ["area calculator", "volume calculator", "surface area", "perimeter", "circle area", "triangle area", "cylinder volume", "square metres", "land area", "hectare", "paint calculator", "tile calculator", "concrete calculator", "kalkulator luas", "kalkulator volume", "luas lingkaran", "luas segitiga", "volume tabung", "luas permukaan", "keliling", "luas tanah", "ubin", "bata", "tumbak", "are", "hektare", "hitung keramik", "hitung cat", "hitung beton cor"],
    icon: Cuboid,
    summary: "Area, perimeter, volume and surface of shapes, land units, plus paint, tile and concrete estimates",
    load: () => import('@/islands/calculators/AreaVolumeCalculator'),
    status: 'beta'
  },
  {
    id: 'compound-interest-calculator',
    name: "Compound Interest & Investment Calculator",
    category: 'Calculators',
    route: '/tools/compound-interest-calculator',
    keywords: ["compound interest", "investment calculator", "savings calculator", "interest calculator", "future value", "monthly deposit", "savings goal", "return on investment", "time deposit", "inflation", "retirement", "doubling time", "bunga majemuk", "kalkulator investasi", "kalkulator deposito", "bunga deposito", "pajak deposito", "simulasi investasi", "target tabungan", "nabung rutin", "reksa dana", "dana pensiun", "bunga berbunga", "imbal hasil"],
    icon: Sprout,
    summary: "Investment growth with monthly deposits, savings goals and time deposits after tax",
    load: () => import('@/islands/calculators/CompoundInterestCalculator'),
    status: 'beta'
  },
  {
    id: 'kpr-calculator',
    name: 'KPR / Mortgage Calculator',
    category: 'Calculators',
    route: '/tools/kpr-calculator',
    keywords: ['kpr', 'mortgage', 'cicilan', 'home loan', 'kalkulator kpr', 'angsuran', 'amortization', 'installment', 'bunga', 'pinjaman'],
    icon: Home,
    summary: 'Calculate monthly home-loan installments and amortisation',
    load: () => import('@/islands/calculators/KprCalculator'),
    status: 'beta'
  },
  {
    id: 'zakat-calculator',
    name: 'Zakat Calculator',
    category: 'Calculators',
    route: '/tools/zakat-calculator',
    keywords: ['zakat', 'kalkulator zakat', 'zakat maal', 'zakat penghasilan', 'nisab', 'kalkulator zakat mal', 'sedekah', 'islam'],
    icon: HeartHandshake,
    summary: 'Calculate zakat maal and zakat penghasilan (2.5%)',
    load: () => import('@/islands/calculators/ZakatCalculator'),
    status: 'beta',
    theme: 'ramadan'
  },
  {
    id: 'waris-calculator',
    name: "Islamic Inheritance (Faraid) Calculator",
    category: 'Calculators',
    route: '/tools/waris-calculator',
    keywords: ["islamic inheritance calculator", "faraid", "faraid calculator", "mirath", "inheritance shares", "kalkulator waris", "hitung warisan", "pembagian warisan", "waris islam", "ilmu faraid", "pembagian harta warisan", "hak waris anak perempuan", "ahli waris", "aul", "radd", "khi", "kompilasi hukum islam"],
    icon: Split,
    summary: "Divide an estate by Islamic inheritance rules (faraid): shares, 'aul, radd and blocked heirs",
    load: () => import('@/islands/calculators/WarisCalculator'),
    status: 'beta',
    theme: 'ramadan'
  },
  {
    id: 'gold-calculator',
    name: "Gold Calculator (Price, Karat, Buyback)",
    category: 'Calculators',
    route: '/tools/gold-calculator',
    keywords: ["gold calculator", "gold price per gram", "gold value", "karat to purity", "18k gold", "24k", "gold buyback", "antam", "kalkulator emas", "hitung harga emas", "harga emas per gram", "emas 24 karat", "emas 18k", "kadar emas", "karat emas", "buyback emas", "untung emas", "investasi emas", "zakat emas"],
    icon: Gem,
    summary: "Value gold by weight and karat, convert karat to purity and see buyback profit",
    load: () => import('@/islands/calculators/GoldCalculator'),
    status: 'beta'
  },
  {
    id: 'jadwal-sholat',
    perVisit: true,
    name: "Prayer Times & Qibla Direction",
    category: 'Calculators',
    route: '/tools/jadwal-sholat',
    keywords: ["jadwal sholat", "jadwal shalat", "waktu sholat", "prayer times", "salah times", "imsak", "subuh", "maghrib", "arah kiblat", "qibla", "kiblat", "kemenag", "jadwal imsakiyah"],
    icon: Compass,
    summary: "Prayer times for any Indonesian city (Kemenag method) and the Qibla direction",
    load: () => import('@/islands/calculators/JadwalSholat'),
    status: 'beta',
    theme: 'ramadan'
  },
  {
    id: 'marketplace-profit',
    name: "Marketplace Fee & Profit Calculator",
    category: 'Calculators',
    route: '/tools/marketplace-profit',
    keywords: ["marketplace fee calculator", "shopee fee", "biaya admin shopee", "tokopedia", "tiktok shop", "komisi dinamis", "komisi platform", "kalkulator shopee", "laba jualan online", "harga jual shopee", "seller profit", "break even price", "margin", "potongan marketplace", "biaya proses pesanan"],
    icon: Store,
    summary: "Compare fees, payout, profit and the price you need on Shopee, Tokopedia and TikTok Shop",
    load: () => import('@/islands/calculators/MarketplaceProfit'),
    status: 'beta'
  },
  {
    id: 'hpp-calculator',
    name: "Production Cost (HPP) & Selling Price Calculator",
    category: 'Calculators',
    route: '/tools/hpp-calculator',
    keywords: ["hpp", "harga pokok produksi", "harga pokok penjualan", "kalkulator hpp", "cara menghitung hpp", "harga jual", "markup", "margin", "recipe cost calculator", "food cost", "production cost", "selling price", "wholesale price", "harga grosir", "break even", "titik impas", "umkm"],
    icon: ChefHat,
    summary: "Cost per unit from materials, labour and overhead, then the price from markup or margin",
    load: () => import('@/islands/calculators/HppCalculator'),
    status: 'beta'
  },
  {
    id: 'kalender-indonesia',
    name: "Indonesian Calendar 2027 & Holidays",
    category: 'Calculators',
    route: '/tools/kalender-indonesia',
    keywords: ["kalender 2027", "libur nasional 2027", "cuti bersama 2027", "hari libur", "tanggal merah", "kalender indonesia", "kalender jawa", "pasaran", "kalender hijriah", "indonesian holidays", "calendar 2027", "long weekend", "libur panjang"],
    icon: CalendarRange,
    summary: "2027 calendar with national holidays, cuti bersama, Javanese pasaran and Hijri dates",
    load: () => import('@/islands/calculators/KalenderIndonesia'),
    status: 'beta'
  },
  {
    id: 'imsakiyah-ramadan',
    name: "Ramadan Imsak & Iftar Times",
    category: 'Calculators',
    route: '/tools/imsakiyah-ramadan',
    keywords: ["imsakiyah", "jadwal imsakiyah", "jadwal imsakiyah 2027", "jadwal buka puasa", "buka puasa", "berbuka", "waktu berbuka", "imsak", "imsak hari ini", "ramadan 2027", "ramadhan 2027", "puasa 2027", "ramadan 1448", "ramadan 2028", "ramadhan 2028", "puasa 2028", "awal puasa", "jadwal puasa", "iftar time", "iftar", "suhoor", "sahur", "fasting times", "ramadan timetable", "subuh", "maghrib"],
    icon: Sunset,
    summary: "Live countdown to iftar and Imsak for any Indonesian city, with the full Ramadan timetable",
    load: () => import('@/islands/calculators/ImsakiyahRamadan'),
    status: 'beta',
    theme: 'ramadan'
  },
  {
    id: 'hijri-converter',
    name: "Hijri ⇄ Gregorian Converter",
    category: 'Calculators',
    route: '/tools/hijri-converter',
    keywords: ["hijri converter", "hijri to gregorian", "gregorian to hijri", "islamic calendar", "hijri date today", "konversi hijriah", "kalender hijriah", "tanggal hijriah hari ini", "masehi ke hijriah", "hijriah ke masehi", "kalender islam", "tanggal islam", "pasaran", "weton", "ramadan", "muharram"],
    icon: MoonStar,
    summary: "Convert dates between the Hijri and Gregorian calendars, with day name and pasaran",
    load: () => import('@/islands/calculators/HijriConverter'),
    status: 'beta',
    theme: 'ramadan'
  },
  {
    id: 'thr-calculator',
    name: 'THR Calculator',
    category: 'Calculators',
    route: '/tools/thr-calculator',
    keywords: ['thr', 'tunjangan hari raya', 'kalkulator thr', 'holiday allowance', 'thr proporsional', 'gaji', 'karyawan', 'lebaran'],
    icon: Gift,
    summary: 'Calculate THR (holiday allowance), full or prorated',
    load: () => import('@/islands/calculators/ThrCalculator'),
    status: 'beta'
  },
  {
    id: 'pesangon-calculator',
    name: "Severance Pay Calculator (Indonesia)",
    category: 'Calculators',
    route: '/tools/pesangon-calculator',
    keywords: ["severance calculator", "severance pay indonesia", "pesangon", "kalkulator pesangon", "hitung pesangon", "pesangon phk", "uang pesangon", "upmk", "uang penghargaan masa kerja", "uang penggantian hak", "uang pisah", "phk", "layoff", "resign", "pensiun", "kompensasi pkwt", "uang kompensasi kontrak", "uu 27 2026", "pp 35 2021", "pajak pesangon"],
    icon: Briefcase,
    summary: "Severance, long-service pay and contract compensation under Indonesian labour law, with the articles",
    load: () => import('@/islands/calculators/PesangonCalculator'),
    status: 'beta'
  },
  {
    id: 'lembur-calculator',
    name: "Overtime Pay Calculator (Indonesia)",
    category: 'Calculators',
    route: '/tools/lembur-calculator',
    keywords: ["overtime calculator", "overtime pay", "overtime indonesia", "lembur", "upah lembur", "kalkulator lembur", "hitung lembur", "uang lembur", "lembur hari libur", "lembur 5 hari kerja", "lembur 6 hari kerja", "1/173", "upah per jam", "lembur tanggal merah", "gaji lembur"],
    icon: Clock9,
    summary: "Overtime pay per shift or month: 1/173, working days, rest days and public holidays",
    load: () => import('@/islands/calculators/LemburCalculator'),
    status: 'beta'
  },
  {
    id: 'spt-tahunan-calculator',
    name: "Annual Income Tax Calculator (SPT Tahunan)",
    category: 'Calculators',
    route: '/tools/spt-tahunan-calculator',
    keywords: ["spt tahunan", "kalkulator spt", "hitung spt tahunan", "1770s", "1770ss", "1770 s", "1770 ss", "kurang bayar", "lebih bayar", "nihil", "pph orang pribadi", "pajak tahunan", "bukti potong a1", "1721 a1", "ptkp", "pph 29", "pajak umkm", "pph final umkm", "0,5%", "coretax", "annual income tax indonesia", "tax return indonesia"],
    icon: ClipboardCheck,
    summary: "Check your yearly income tax: underpaid, zero or overpaid, plus the final 0.5% for small businesses",
    load: () => import('@/islands/calculators/SptTahunan'),
    status: 'beta'
  },
  {
    id: 'pajak-kendaraan-calculator',
    name: "Vehicle Tax & Late Fine Calculator (Indonesia)",
    category: 'Calculators',
    route: '/tools/pajak-kendaraan-calculator',
    keywords: ["pajak kendaraan", "pajak motor", "pajak mobil", "denda pajak motor", "denda pajak mobil", "hitung denda pajak kendaraan", "telat bayar pajak motor", "pkb", "opsen pkb", "swdkllj", "njkb", "stnk", "samsat", "pajak progresif", "vehicle tax indonesia", "motorcycle tax", "road tax", "late fine"],
    icon: Car,
    summary: "Yearly PKB, opsen and SWDKLLJ with the late fine, also for several unpaid years",
    load: () => import('@/islands/calculators/PajakKendaraan'),
    status: 'beta'
  },
  {
    id: 'token-listrik-calculator',
    name: "Electricity Token & Bill Calculator (PLN)",
    category: 'Calculators',
    route: '/tools/token-listrik-calculator',
    keywords: ["token listrik", "kalkulator token listrik", "token listrik 100 ribu berapa kwh", "kwh", "pln", "tarif listrik", "tarif listrik 2026", "hitung tagihan listrik", "biaya listrik", "pemakaian listrik", "watt ke kwh", "ppj", "listrik 900 va", "listrik 1300 va", "listrik 2200 va", "electricity calculator", "electricity cost", "prepaid electricity", "appliance energy cost"],
    icon: Zap,
    summary: "Turn a PLN token into kWh and back, and see what each appliance costs a month",
    load: () => import('@/islands/calculators/TokenListrik'),
    status: 'beta'
  },
  {
    id: 'bbm-calculator',
    name: "Fuel Cost Calculator",
    category: 'Calculators',
    route: '/tools/bbm-calculator',
    keywords: ["fuel cost calculator", "gas calculator", "petrol cost", "trip cost", "fuel consumption", "km per litre", "l/100km", "bbm", "kalkulator bbm", "hitung bensin", "biaya bensin", "biaya perjalanan", "konsumsi bbm", "ongkos mudik", "biaya tol", "pertalite", "pertamax", "patungan bensin"],
    icon: Fuel,
    summary: "Fuel cost of a trip with toll, parking, return journey and a share per passenger",
    load: () => import('@/islands/calculators/BbmCalculator'),
    status: 'beta'
  },
  {
    id: 'split-bill',
    name: "Split Bill Calculator",
    category: 'Calculators',
    route: '/tools/split-bill',
    keywords: ["split bill", "split the bill", "bill splitter", "split bill calculator", "patungan", "bagi tagihan", "bagi bill", "hitung patungan", "split bill online", "restaurant bill", "pajak restoran", "pb1", "service charge", "who owes whom", "utang teman", "makan bareng"],
    icon: UtensilsCrossed,
    summary: "Split a restaurant bill by item, with discount, service and tax, and see who pays whom",
    load: () => import('@/islands/calculators/SplitBill'),
    status: 'beta'
  },
  {
    id: 'weton-calculator',
    name: "Javanese Weton Calculator",
    category: 'Calculators',
    route: '/tools/weton-calculator',
    keywords: ["weton", "cek weton", "kalkulator weton", "neptu", "hitung neptu", "weton jodoh", "hitung weton jodoh", "primbon jawa", "pasaran jawa", "javanese calendar", "javanese weton", "ratu pegat topo pesthi", "hari baik", "selamatan", "40 hari", "100 hari", "1000 hari", "hitung 1000 hari orang meninggal", "nyewu", "matang puluh"],
    icon: CalendarHeart,
    summary: "Weton and neptu of a date, combined neptu of two people, and 40, 100 and 1000 day selamatan dates",
    load: () => import('@/islands/calculators/WetonCalculator'),
    status: 'beta'
  },
  {
    id: 'salary-calculator',
    perVisit: true,
    name: "Net Salary Calculator (PPh 21 & BPJS)",
    category: 'Calculators',
    route: '/tools/salary-calculator',
    keywords: ["salary calculator", "net salary", "take home pay", "pph 21", "ter", "tarif efektif", "bpjs", "bpjs kesehatan", "jht", "jaminan pensiun", "kalkulator gaji", "gaji bersih", "hitung gaji", "potongan gaji", "pajak gaji", "ptkp", "payroll indonesia"],
    icon: Banknote,
    summary: "Take-home pay after BPJS and PPh 21 (TER monthly, December reconciliation)",
    load: () => import('@/islands/calculators/SalaryCalculator'),
    status: 'beta'
  },
  {
    id: 'currency-converter',
    name: "Currency Converter (Rupiah)",
    category: 'Calculators',
    route: '/tools/currency-converter',
    keywords: ["currency converter", "exchange rate", "usd to idr", "dollar to rupiah", "rupiah", "kurs", "kurs dollar", "kurs rupiah hari ini", "konversi mata uang", "1 dolar berapa rupiah", "dolar ke rupiah", "ringgit ke rupiah", "yen ke rupiah", "riyal ke rupiah", "sgd to idr", "ecb rates"],
    icon: Coins,
    summary: "Convert rupiah to and from other currencies with daily ECB reference rates",
    load: () => import('@/islands/calculators/CurrencyConverter'),
    status: 'beta'
  },
  {
    id: 'discount-calculator',
    name: "Discount Calculator",
    category: 'Calculators',
    route: '/tools/discount-calculator',
    keywords: ["discount calculator", "sale price", "percent off", "stacked discount", "buy 2 get 1", "bogo", "voucher", "kalkulator diskon", "hitung diskon", "diskon bertingkat", "diskon 50 + 20", "beli 2 gratis 1", "harga setelah diskon", "potongan harga", "ppn"],
    icon: BadgePercent,
    summary: "Price after a discount: stacked discounts, buy X get Y, vouchers and PPN",
    load: () => import('@/islands/calculators/DiscountCalculator'),
    status: 'beta'
  },
  {
    id: 'loan-calculator',
    name: "Loan Instalment Calculator",
    category: 'Calculators',
    route: '/tools/loan-calculator',
    keywords: ["loan calculator", "instalment", "installment", "flat interest", "annuity", "amortization", "personal loan", "car loan", "kalkulator cicilan", "kalkulator pinjaman", "simulasi kredit", "cicilan motor", "cicilan mobil", "kta", "bunga flat", "bunga efektif", "anuitas", "angsuran"],
    icon: PiggyBank,
    summary: "Monthly instalment with flat or annuity interest, schedule and comparison",
    load: () => import('@/islands/calculators/LoanCalculator'),
    status: 'beta'
  },
  {
    id: 'random-generator',
    name: "Random Number, Dice & Coin",
    category: 'Calculators',
    route: '/tools/random-generator',
    keywords: ["random number generator", "rng", "random number", "dice roller", "roll dice", "d20", "d6", "coin flip", "flip a coin", "heads or tails", "angka acak", "acak angka", "nomor acak", "lempar dadu", "dadu online", "lempar koin", "angka atau gambar", "undian angka", "kocok angka"],
    icon: Dices,
    summary: "Fair random numbers, dice rolls (d4–d20) and coin flips with a history",
    load: () => import('@/islands/calculators/RandomGenerator'),
    status: 'beta'
  },
  {
    id: 'wheel-spinner',
    name: 'Wheel Spinner / Random Picker',
    category: 'Games',
    route: '/tools/wheel-spinner',
    keywords: ['wheel', 'spinner', 'random picker', 'wheel of names', 'random name', 'giveaway', 'decision', 'roda putar', 'undian', 'pemilih acak'],
    icon: Disc3,
    summary: 'Spin a wheel to pick a name or option at random',
    load: () => import('@/islands/games/WheelSpinner'),
    status: 'beta'
  },
  {
    id: '2048',
    name: '2048 Game',
    category: 'Games',
    route: '/tools/2048',
    keywords: ['2048', 'game', 'puzzle', 'tiles', 'merge', 'number game', 'cheat', 'auto solve', 'main 2048'],
    icon: Grid3x3,
    summary: 'Play 2048 with undo and an auto-play cheat',
    load: () => import('@/islands/games/Game2048'),
    status: 'beta'
  },
  {
    id: 'word-guess',
    perVisit: true,
    name: 'Daily Word Guess',
    category: 'Games',
    route: '/tools/word-guess',
    keywords: ['word guess', 'wordle', 'word game', 'daily word', 'guess the word', 'word puzzle', 'kata', 'tebak kata', 'teka-teki kata'],
    icon: WholeWord,
    summary: 'A Wordle-style daily word puzzle in English & Bahasa',
    load: () => import('@/islands/games/WordGuess'),
    status: 'beta'
  },
  {
    id: 'flappy-bird',
    name: 'Flying Bird Game',
    category: 'Games',
    route: '/tools/flappy-bird',
    keywords: ['flappy bird', 'flying bird', 'game', 'arcade', 'tap game', 'burung terbang', 'game burung'],
    icon: Bird,
    summary: 'A flappy-bird style arcade game — tap to fly through the gaps',
    load: () => import('@/islands/games/FlappyBird'),
    status: 'beta'
  },
  {
    id: 'block-puzzle',
    name: 'Block Puzzle',
    category: 'Games',
    route: '/tools/block-puzzle',
    keywords: ['block puzzle', 'blocks game', '8x8 puzzle', 'drag blocks', 'line clear puzzle', 'puzzle blok', 'game puzzle'],
    icon: ToyBrick,
    summary: 'Drag pieces onto an 8×8 board — clear full rows & columns',
    load: () => import('@/islands/games/BlockPuzzle'),
    status: 'beta'
  },
  {
    id: 'dino-run',
    name: 'Dino Run',
    category: 'Games',
    route: '/tools/dino-run',
    keywords: ['dino game', 'dinosaur game', 'offline game', 'endless runner', 'jump game', 'game dino', 'game lari'],
    icon: Footprints,
    summary: 'Endless runner with double jump, ducking & day/night cycles',
    load: () => import('@/islands/games/DinoRun'),
    status: 'beta'
  },
  {
    id: 'fruit-merge',
    name: 'Fruit Merge',
    category: 'Games',
    route: '/tools/fruit-merge',
    keywords: ['fruit merge', 'suika', 'suika game', 'watermelon game', 'merge game', 'drop fruit', 'physics puzzle', 'gabung buah', 'buah', 'game semangka'],
    icon: Apple,
    summary: 'Suika-style physics puzzle — drop & merge fruits into a watermelon',
    load: () => import('@/islands/games/FruitMerge'),
    status: 'beta'
  },
  {
    id: 'snake',
    name: 'Snake Game',
    category: 'Games',
    route: '/tools/snake',
    keywords: ['snake game', 'classic snake', 'snake online', 'retro snake', 'game ular', 'ular'],
    icon: Rabbit,
    summary: 'Classic snake with bonus food, wall wrap & queued turns',
    load: () => import('@/islands/games/SnakeGame'),
    status: 'beta'
  },
  {
    id: 'sudoku',
    name: "Sudoku",
    category: 'Games',
    route: '/tools/sudoku',
    keywords: ["sudoku", "sudoku online", "free sudoku", "easy sudoku", "hard sudoku", "expert sudoku", "sudoku puzzle", "sudoku generator", "number puzzle", "sudoku gratis", "main sudoku", "game sudoku", "teka-teki angka", "sudoku mudah", "sudoku sulit"],
    icon: Grid3x3,
    summary: "Sudoku in four levels with notes, hints that explain themselves and exactly one solution",
    load: () => import('@/islands/games/SudokuGame'),
    status: 'beta'
  },
  {
    id: 'tic-tac-toe',
    name: "Tic-Tac-Toe",
    category: 'Games',
    route: '/tools/tic-tac-toe',
    keywords: ["tic tac toe", "tic-tac-toe", "tictactoe", "noughts and crosses", "xo game", "three in a row", "two player game", "xox", "catur jawa", "game xo", "game berdua", "game 2 pemain", "tiga berjajar"],
    icon: Hash,
    summary: "Three in a row against the computer in three levels, or for two players on one screen",
    load: () => import('@/islands/games/TicTacToe'),
    status: 'beta'
  },
  {
    id: 'chess',
    name: "Chess vs Computer",
    category: 'Games',
    route: '/tools/chess',
    keywords: ["chess", "chess online", "chess vs computer", "play chess", "chess against computer", "free chess", "chess engine", "two player chess", "chess game", "catur", "main catur", "catur online", "catur lawan komputer", "game catur", "catur gratis", "catur 2 pemain", "skakmat"],
    icon: Crown,
    summary: "Full chess against a computer in five levels, or for two players on one screen",
    load: () => import('@/islands/games/ChessGame'),
    status: 'beta'
  },
  {
    id: 'mine-finder',
    name: "Mine Finder",
    category: 'Games',
    route: '/tools/mine-finder',
    keywords: ["mine finder", "mines game", "minesweeper", "minesweeper online", "mine sweeper", "find the mines", "logic game", "game ranjau", "cari ranjau", "game bom", "penyapu ranjau", "game logika", "ladang ranjau"],
    icon: Bomb,
    summary: "Find the hidden mines by logic in three levels, with a first click that is always safe",
    load: () => import('@/islands/games/MineFinder'),
    status: 'beta'
  },
  {
    id: 'solitaire',
    name: "Solitaire",
    category: 'Games',
    route: '/tools/solitaire',
    keywords: ["solitaire", "klondike", "klondike solitaire", "free solitaire", "solitaire online", "patience", "card game", "draw 3 solitaire", "solitaire gratis", "game kartu", "main solitaire", "game solitaire", "kartu remi"],
    icon: Spade,
    summary: "Klondike solitaire with draw 1 or draw 3, tap or drag, hints and unlimited undo",
    load: () => import('@/islands/games/SolitaireGame'),
    status: 'beta'
  },
  {
    id: 'memory-game',
    name: "Memory Game",
    category: 'Games',
    route: '/tools/memory-game',
    keywords: ["memory game", "matching game", "find the pairs", "card matching game", "memory cards", "concentration game", "brain game", "memory game for kids", "game memori", "cari pasangan", "game mencocokkan gambar", "game ingatan", "game asah otak", "game anak", "kartu berpasangan"],
    icon: Copy,
    summary: "Find the pairs of cards, alone or with two players, from 12 to 36 cards",
    load: () => import('@/islands/games/MemoryGame'),
    status: 'beta'
  },
  {
    id: 'onet',
    name: 'Onet Connect',
    category: 'Games',
    route: '/tools/onet',
    keywords: ['onet', 'onet connect', 'tile match game', 'connect pairs', 'pikachu game', 'game onet', 'cocokkan ubin'],
    icon: Link2,
    summary: 'Match tile pairs joined by a line with at most two turns',
    load: () => import('@/islands/games/OnetGame'),
    status: 'beta'
  },
  {
    id: 'pdf-organize',
    name: 'Organize PDF',
    category: 'PDF',
    route: '/tools/pdf-organize',
    keywords: ['organize pdf', 'reorder pages', 'rearrange', 'delete pages', 'page numbers', 'sort pdf'],
    icon: ListOrdered,
    summary: 'Drag to reorder or delete PDF pages and add page numbers',
    load: () => import('@/islands/pdf/PdfOrganize'),
    status: 'beta'
  },
  {
    id: 'pdf-sign',
    name: 'Sign PDF',
    category: 'PDF',
    route: '/tools/pdf-sign',
    keywords: ['sign pdf', 'esign', 'signature', 'e-signature', 'sign document', 'draw signature'],
    icon: FileSignature,
    summary: 'Draw or upload a signature and place it on a PDF',
    load: () => import('@/islands/pdf/PdfSign'),
    status: 'beta'
  },
  {
    id: 'pdf-fill',
    name: 'Fill PDF (Add Text)',
    category: 'PDF',
    route: '/tools/pdf-fill',
    keywords: ['fill pdf', 'fill pdf form', 'add text to pdf', 'edit pdf', 'type on pdf', 'pdf form filler', 'write on pdf', 'checkbox', 'insert date'],
    icon: PenLine,
    summary: 'Type text, checkmarks and dates onto a PDF form',
    load: () => import('@/islands/pdf/PdfFill'),
    status: 'beta'
  },
  {
    id: 'pdf-edit',
    name: "Edit PDF",
    category: 'PDF',
    route: '/tools/pdf-edit',
    keywords: ["edit pdf", "pdf editor", "add text to pdf", "annotate pdf", "draw on pdf", "highlight pdf", "add image to pdf", "pdf markup", "white out pdf", "arrow", "shapes", "edit pdf online", "tambah teks pdf", "tulis di pdf", "coret pdf", "stabilo pdf", "tambah gambar pdf"],
    icon: Pencil,
    summary: "Add text, images, signatures, shapes, highlights and marks to PDF pages",
    load: () => import('@/islands/pdf/PdfEdit'),
    status: 'beta'
  },
  {
    id: 'pdf-page-numbers',
    name: 'Add Page Numbers to PDF',
    category: 'PDF',
    route: '/tools/pdf-page-numbers',
    keywords: ['add page numbers to pdf', 'pdf page numbers', 'number pdf pages', 'paginate pdf', 'page numbering', 'bates'],
    icon: ListOrdered,
    summary: 'Add page numbers to a PDF, positioned and formatted',
    load: () => import('@/islands/pdf/PdfPageNumbers'),
    status: 'beta'
  },
  {
    id: 'pdf-redact',
    name: 'Redact PDF',
    category: 'PDF',
    route: '/tools/pdf-redact',
    keywords: ['redact pdf', 'redaction', 'black out', 'remove text', 'hide sensitive', 'censor pdf', 'sensor pdf', 'blackout', 'privacy'],
    icon: Highlighter,
    summary: 'Permanently remove sensitive text and images from a PDF',
    load: () => import('@/islands/pdf/PdfRedact'),
    status: 'beta'
  },
  {
    id: 'pdf-scrub-metadata',
    name: 'PDF Metadata Scrubber',
    category: 'PDF',
    route: '/tools/pdf-scrub-metadata',
    keywords: ['pdf metadata', 'remove metadata', 'scrub metadata', 'author', 'strip metadata', 'xmp', 'privacy', 'clean pdf', 'metadata pdf'],
    icon: Tags,
    summary: 'Remove hidden author, dates and XMP metadata from a PDF',
    load: () => import('@/islands/pdf/PdfScrubMetadata'),
    status: 'beta'
  },
  {
    id: 'excel-to-pdf',
    name: "Excel to PDF",
    category: 'PDF',
    route: '/tools/excel-to-pdf',
    keywords: ["excel to pdf", "xlsx to pdf", "xls to pdf", "spreadsheet to pdf", "csv to pdf", "ods to pdf", "convert excel", "excel ke pdf", "ubah excel ke pdf"],
    icon: FileSpreadsheet,
    summary: "Convert XLSX, XLS, ODS or CSV spreadsheets to PDF with real text",
    load: () => import('@/islands/pdf/ExcelToPdf'),
    status: 'beta'
  },
  {
    id: 'html-to-pdf',
    name: "HTML to PDF",
    category: 'PDF',
    route: '/tools/html-to-pdf',
    keywords: ["html to pdf", "convert html to pdf", "html file to pdf", "html code to pdf", "print html", "save html as pdf", "webpage to pdf", "html ke pdf", "ubah html ke pdf", "konversi html pdf", "cetak html", "simpan html jadi pdf"],
    icon: FileCode2,
    summary: "Paste HTML or open an .html file, set the page, and save it as a PDF with selectable text",
    load: () => import('@/islands/pdf/HtmlToPdf'),
    status: 'beta'
  },
  {
    id: 'pdf-to-excel',
    name: 'PDF to Excel (CSV)',
    category: 'PDF',
    route: '/tools/pdf-to-excel',
    keywords: ['pdf to excel', 'pdf to csv', 'extract table', 'pdf table', 'spreadsheet', 'convert', 'pdf ke excel', 'tabel pdf'],
    icon: FileSpreadsheet,
    summary: 'Extract PDF tables and text into a CSV for Excel (best effort)',
    load: () => import('@/islands/pdf/PdfToExcel'),
    status: 'beta'
  },
  {
    id: 'pdf-to-text',
    name: "PDF to Text",
    category: 'PDF',
    route: '/tools/pdf-to-text',
    keywords: ["pdf to text", "pdf to txt", "extract text from pdf", "copy text from pdf", "pdf text extractor", "convert pdf to text", "pdf to plain text", "get text out of pdf", "pdf to notepad", "pdf ke teks", "pdf ke txt", "ambil teks dari pdf", "salin teks pdf", "ekstrak teks pdf", "ubah pdf ke teks", "copy teks dari pdf", "pdf ke notepad"],
    icon: FileType2,
    summary: "Extract the text of a PDF as paragraphs, lines or in its page layout, then copy it or save a .txt file",
    load: () => import('@/islands/pdf/PdfToText'),
    status: 'beta'
  },
  {
    id: 'pdf-to-pptx',
    name: "PDF to PowerPoint",
    category: 'PDF',
    route: '/tools/pdf-to-pptx',
    keywords: ["pdf to powerpoint", "pdf to ppt", "pdf to pptx", "convert pdf to powerpoint", "pdf to slides", "pdf to google slides", "pdf to presentation", "edit pdf in powerpoint", "pdf slides to ppt", "pdf ke powerpoint", "pdf ke ppt", "pdf ke pptx", "ubah pdf ke ppt", "ubah pdf ke powerpoint", "pdf jadi slide", "pdf ke presentasi", "konversi pdf ke ppt"],
    icon: MonitorUp,
    summary: "Turn PDF pages into PowerPoint slides with editable text boxes, or as exact pictures",
    load: () => import('@/islands/pdf/PdfToPptx'),
    status: 'beta'
  },
  {
    id: 'epub-to-pdf',
    name: "EPUB to PDF",
    category: 'PDF',
    route: '/tools/epub-to-pdf',
    keywords: ["epub to pdf", "convert epub", "ebook to pdf", "epub converter", "epub pdf", "print epub", "kindle epub to pdf", "novel to pdf", "epub ke pdf", "ubah epub ke pdf", "konversi epub", "ebook ke pdf", "cetak epub", "novel epub ke pdf", "buku digital ke pdf"],
    icon: BookDown,
    summary: "Convert an EPUB e-book to a PDF with selectable text, bookmarks and your choice of page and letter size",
    load: () => import('@/islands/documents/EpubToPdf'),
    status: 'beta'
  },
  {
    id: 'pdf-booklet',
    name: 'PDF Booklet Imposition',
    category: 'PDF',
    route: '/tools/pdf-booklet',
    keywords: ['booklet', 'imposition', 'saddle stitch', 'zine', 'print booklet', 'fold', '2-up', 'signature', 'buku lipat'],
    icon: BookCopy,
    summary: 'Rearrange PDF pages to print and fold into a booklet',
    load: () => import('@/islands/pdf/BookletImposition'),
    status: 'beta'
  },
  {
    id: 'cron-expression',
    perVisit: true,
    name: 'Cron Expression',
    category: 'Dev',
    route: '/tools/cron-expression',
    keywords: ['cron', 'crontab', 'schedule', 'scheduler', 'expression', 'timer', 'interval', 'recurring', 'task', 'job', 'unix', 'linux', 'automation'],
    icon: CalendarClock,
    summary: 'Parse and explain cron expressions with next scheduled run times',
    load: () => import('@/islands/dev/CronExplainer'),
    status: 'beta'
  },
  {
    id: 'clipboard-inspector',
    name: 'Clipboard Inspector',
    category: 'Dev',
    route: '/tools/clipboard-inspector',
    keywords: ['clipboard', 'paste', 'copy', 'inspect', 'viewer', 'image', 'video', 'audio', 'text', 'html', 'file', 'binary', 'content'],
    icon: ClipboardPaste,
    summary: 'Inspect and save clipboard contents — text, images, video, audio, and files',
    load: () => import('@/islands/dev/ClipboardInspector'),
    status: 'beta'
  },
  {
    id: 'docx-viewer',
    name: 'Word (DOCX) Viewer',
    category: 'Documents',
    route: '/tools/docx-viewer',
    keywords: ['docx', 'word', 'viewer', 'open', 'read', 'document', 'office', 'preview', 'doc'],
    icon: FileText,
    summary: 'Open and read Word .docx files in your browser',
    load: () => import('@/islands/documents/DocxViewer'),
    status: 'beta'
  },
  {
    id: 'spreadsheet-viewer',
    name: 'Spreadsheet/CSV Viewer',
    category: 'Documents',
    route: '/tools/spreadsheet-viewer',
    keywords: ['spreadsheet', 'excel', 'xlsx', 'xls', 'ods', 'csv', 'viewer', 'open', 'read', 'sheet', 'opendocument', 'calc'],
    icon: FileSpreadsheet,
    summary: 'Open Excel, OpenDocument and CSV spreadsheets in your browser',
    load: () => import('@/islands/documents/SpreadsheetViewer'),
    status: 'beta'
  },
  {
    id: 'epub-reader',
    name: 'EPUB Reader',
    category: 'Documents',
    route: '/tools/epub-reader',
    keywords: ['epub', 'ebook', 'e-book', 'reader', 'book', 'read', 'viewer', 'open', 'kindle', 'ereader'],
    icon: BookOpen,
    summary: 'Read EPUB e-books in your browser with chapters and text sizing',
    load: () => import('@/islands/documents/EpubReader'),
    status: 'beta'
  },
  {
    id: 'odt-viewer',
    name: 'OpenDocument (ODT) Viewer',
    category: 'Documents',
    route: '/tools/odt-viewer',
    keywords: ['odt', 'opendocument', 'libreoffice', 'openoffice', 'writer', 'viewer', 'open', 'read', 'document', 'word processor'],
    icon: FileType2,
    summary: 'Open and read OpenDocument Text .odt files in your browser',
    load: () => import('@/islands/documents/OdtViewer'),
    status: 'beta'
  },
  {
    id: 'docx-to-pdf',
    name: 'Word (DOCX) to PDF',
    category: 'Documents',
    route: '/tools/docx-to-pdf',
    keywords: ['docx', 'word', 'pdf', 'convert', 'converter', 'doc to pdf', 'word to pdf', 'export', 'save as pdf'],
    icon: FileDown,
    summary: 'Convert Word .docx documents to PDF in your browser',
    load: () => import('@/islands/documents/DocxToPdf'),
    status: 'beta'
  },
  {
    id: 'pdf-to-docx',
    name: 'PDF to Word (DOCX)',
    category: 'Documents',
    route: '/tools/pdf-to-docx',
    keywords: ['pdf', 'docx', 'word', 'convert', 'converter', 'pdf to word', 'pdf to docx', 'editable', 'ocr', 'extract', 'scanned'],
    icon: FileOutput,
    summary: 'Convert a PDF to an editable Word document (with OCR for scans)',
    load: () => import('@/islands/documents/PdfToDocx'),
    status: 'beta'
  },
  {
    id: 'document-convert',
    name: 'Document Converter',
    category: 'Documents',
    route: '/tools/document-convert',
    keywords: ['document', 'convert', 'converter', 'pandoc', 'markdown', 'docx', 'word', 'odt', 'epub', 'html', 'rst', 'latex', 'md to docx', 'docx to markdown', 'docx to html', 'konversi dokumen', 'ubah dokumen', 'markdown ke word'],
    icon: FileType2,
    summary: 'Convert Markdown, Word, ODT, EPUB, HTML, RST and LaTeX with Pandoc',
    load: () => import('@/islands/documents/DocumentConvert'),
    needsIsolation: true,
    status: 'beta'
  },
  {
    id: 'markdown',
    name: 'Markdown Preview',
    category: 'Dev',
    route: '/tools/markdown',
    keywords: ['markdown', 'md', 'preview', 'render', 'html', 'readme', 'markdown viewer', 'open md file', 'view markdown', 'md viewer', 'markdown reader'],
    icon: FileText,
    summary: 'View, edit & preview Markdown — open .md files, full-screen',
    load: () => import('@/islands/dev/Markdown'),
    status: 'stable'
  },
  {
    id: 'qr-gen',
    name: 'QR Code Generator',
    category: 'Dev',
    route: '/tools/qr-gen',
    keywords: ['qr', 'qrcode', 'qr code', 'generate', 'barcode', 'url'],
    icon: QrCode,
    summary: 'Generate a QR code from text or a URL',
    load: () => import('@/islands/dev/QrGen'),
    status: 'stable'
  },
  {
    id: 'whatsapp-link',
    name: "WhatsApp Link Generator",
    category: 'Dev',
    route: '/tools/whatsapp-link',
    keywords: ["whatsapp link", "wa.me", "click to chat", "whatsapp link generator", "whatsapp qr code", "whatsapp button", "link wa", "buat link wa", "link whatsapp", "link wa otomatis", "wa me", "pesan otomatis whatsapp", "nomor wa", "tombol whatsapp", "qr code whatsapp"],
    icon: MessageCircle,
    summary: "Make a wa.me click-to-chat link with a pre-filled message, QR code and website button",
    load: () => import('@/islands/dev/WhatsAppLink'),
    status: 'beta'
  },
  {
    id: 'qr-read',
    name: 'QR Code Reader',
    category: 'Dev',
    route: '/tools/qr-read',
    keywords: ['qr', 'qrcode', 'read', 'scan', 'decode', 'reader'],
    icon: ScanLine,
    summary: 'Decode a QR code from an image',
    load: () => import('@/islands/dev/QrRead'),
    status: 'stable'
  },
  {
    id: 'barcode-scanner',
    name: 'Barcode Scanner',
    category: 'Dev',
    route: '/tools/barcode-scanner',
    keywords: ['barcode scanner', 'barcode reader', 'scan barcode', 'ean', 'upc', 'code 128', 'qr', 'data matrix', 'pdf417', 'decode barcode'],
    icon: ScanBarcode,
    summary: 'Scan & decode barcodes and QR codes from camera or image',
    load: () => import('@/islands/dev/BarcodeScanner'),
    status: 'beta'
  },
  {
    id: 'barcode-generator',
    name: 'Barcode Generator',
    category: 'Dev',
    route: '/tools/barcode-generator',
    keywords: ['barcode', 'code 128', 'ean', 'ean13', 'upc', 'code 39', 'itf', 'generate barcode', 'buat barcode'],
    icon: Barcode,
    summary: 'Generate Code 128, EAN, UPC and other barcodes as PNG/SVG',
    load: () => import('@/islands/image/BarcodeGenerator'),
    status: 'beta'
  },
  {
    id: 'timestamp',
    name: 'Timestamp Converter',
    category: 'Dev',
    route: '/tools/timestamp',
    keywords: ['timestamp', 'unix', 'epoch', 'date', 'time', 'iso', 'convert'],
    icon: Clock,
    summary: 'Convert between Unix time and dates',
    load: () => import('@/islands/dev/Timestamp'),
    status: 'stable'
  },
  {
    id: 'base-convert',
    name: 'Number Base Converter',
    category: 'Dev',
    route: '/tools/base-convert',
    keywords: ['base', 'binary', 'octal', 'decimal', 'hex', 'hexadecimal', 'radix', 'convert', 'number'],
    icon: Calculator,
    summary: 'Convert numbers between binary, octal, decimal, and hex',
    load: () => import('@/islands/dev/BaseConvert'),
    status: 'stable'
  },
  {
    id: 'color-convert',
    name: 'Color Converter / Picker',
    category: 'Dev',
    route: '/tools/color-convert',
    keywords: ['color', 'colour', 'hex', 'rgb', 'hsl', 'convert', 'picker', 'palette'],
    icon: Palette,
    summary: 'Pick or Convert colors between HEX, RGB, and HSL',
    load: () => import('@/islands/dev/ColorConvert'),
    status: 'stable'
  },
  {
    id: 'contrast-checker',
    name: 'WCAG Contrast Checker',
    category: 'Dev',
    route: '/tools/contrast-checker',
    keywords: ['contrast', 'wcag', 'accessibility', 'a11y', 'color contrast', 'aa', 'aaa', 'contrast ratio', 'kontras', 'aksesibilitas'],
    icon: Accessibility,
    summary: 'Check text/background colour contrast against WCAG AA & AAA',
    load: () => import('@/islands/dev/ContrastChecker'),
    status: 'beta'
  },
  {
    id: 'braille-converter',
    name: 'Braille Converter',
    category: 'Dev',
    route: '/tools/braille-converter',
    keywords: ['braille', 'braille converter', 'text to braille', 'grade 1', 'unicode braille', 'accessibility', 'huruf braille'],
    icon: Grip,
    summary: 'Convert text to Grade 1 Unicode braille',
    load: () => import('@/islands/dev/BrailleConverter'),
    status: 'beta'
  },
  {
    id: 'url-cleaner',
    name: 'URL Tracking Stripper',
    category: 'Dev',
    route: '/tools/url-cleaner',
    keywords: ['url', 'tracking', 'utm', 'fbclid', 'gclid', 'clean url', 'remove tracking', 'strip parameters', 'privacy', 'share link'],
    icon: Link2Off,
    summary: 'Remove utm_, fbclid, gclid and other tracking parameters from links',
    load: () => import('@/islands/dev/UrlStripper'),
    status: 'beta'
  },
  {
    id: 'label-maker',
    name: "Label Maker (Shipping, Price, Name)",
    category: 'Documents',
    route: '/tools/label-maker',
    keywords: ["label maker", "shipping label", "label pengiriman", "label alamat", "label harga", "price tag", "label nama", "name label", "thermal label", "label thermal 100x150", "stiker", "sticker sheet", "label a4", "cetak label", "barcode label", "olshop", "label undangan", "address label"],
    icon: Tag,
    summary: "Make shipping, price and name labels for thermal printers or A4 sheets, one or many at once",
    load: () => import('@/islands/documents/LabelMaker'),
    status: 'beta'
  },
  {
    id: 'kuitansi-generator',
    name: 'Receipt (Kuitansi) Generator',
    category: 'Documents',
    route: '/tools/kuitansi-generator',
    keywords: ['kuitansi', 'kwitansi', 'receipt', 'receipt generator', 'buat kuitansi', 'contoh kuitansi', 'kuitansi pembayaran', 'kwitansi online', 'terbilang', 'meterai', 'cetak kuitansi', 'payment receipt', 'tanda terima'],
    icon: Receipt,
    summary: 'Make a classic Indonesian receipt with the amount in words, as PDF, PNG or print',
    load: () => import('@/islands/documents/KuitansiGenerator'),
    status: 'beta'
  },
  {
    id: 'surat-generator',
    name: 'Letter Templates (Surat)',
    category: 'Documents',
    route: '/tools/surat-generator',
    keywords: ['surat', 'template surat', 'contoh surat', 'buat surat', 'surat izin', 'surat izin tidak masuk kerja', 'surat izin sekolah', 'surat kuasa', 'surat pernyataan', 'surat keterangan domisili', 'surat pengunduran diri', 'surat resign', 'surat cuti', 'letter template', 'formal letter', 'resignation letter', 'power of attorney'],
    icon: Mail,
    summary: 'Formal Indonesian letters (izin, kuasa, pernyataan, resign, cuti…) as PDF or DOCX',
    load: () => import('@/islands/documents/SuratGenerator'),
    status: 'beta'
  },
  {
    id: 'certificate-maker',
    name: "Certificate Maker",
    category: 'Documents',
    route: '/tools/certificate-maker',
    keywords: ["certificate maker", "certificate generator", "bulk certificate", "award certificate", "certificate of achievement", "certificate of participation", "sertifikat", "buat sertifikat", "pembuat sertifikat", "sertifikat massal", "sertifikat online", "template sertifikat", "piagam", "piagam penghargaan", "sertifikat webinar", "sertifikat pelatihan"],
    icon: Award,
    summary: "Make certificates for a whole list of names, with numbers and signatures, as PDF",
    load: () => import('@/islands/documents/CertificateMaker'),
    status: 'beta'
  },
  {
    id: 'attendance-sheet',
    name: "Attendance Sheet Generator",
    category: 'Documents',
    route: '/tools/attendance-sheet',
    keywords: ["attendance sheet", "attendance list", "attendance register", "class attendance", "employee attendance", "sign in sheet", "event sign-in", "daftar hadir", "absensi", "absen siswa", "absensi kelas", "absensi karyawan", "daftar hadir rapat", "daftar hadir tamu", "format absensi excel", "buku absen", "presensi"],
    icon: ClipboardList,
    summary: "Monthly class or staff attendance grid and event sign-in sheet, as PDF or Excel",
    load: () => import('@/islands/documents/AttendanceSheet'),
    status: 'beta'
  },
  {
    id: 'invitation-maker',
    name: "Invitation Maker",
    category: 'Documents',
    route: '/tools/invitation-maker',
    keywords: ["invitation maker", "invitation card", "birthday invitation", "wedding invitation", "digital invitation", "e-invitation", "party invitation", "meeting invitation", "undangan", "buat undangan", "undangan ulang tahun", "undangan tahlilan", "undangan aqiqah", "undangan pernikahan", "undangan rapat", "undangan digital", "undangan whatsapp", "undangan syukuran", "template undangan"],
    icon: PartyPopper,
    summary: "Birthday, wedding, aqiqah, tahlilan and meeting invitations as a picture or PDF, with guest names",
    load: () => import('@/islands/documents/InvitationMaker'),
    status: 'beta'
  },
  {
    id: 'citation-generator',
    name: "Citation Generator (APA, MLA, Harvard)",
    category: 'Documents',
    route: '/tools/citation-generator',
    keywords: ["citation generator", "apa citation", "apa 7", "mla citation", "harvard referencing", "reference generator", "bibliography maker", "works cited", "in-text citation", "bibtex", "ris", "daftar pustaka", "pembuat daftar pustaka", "buat daftar pustaka", "daftar pustaka online", "sitasi", "kutipan", "format apa", "daftar pustaka skripsi", "daftar pustaka jurnal"],
    icon: Quote,
    summary: "References and in-text citations in APA 7, MLA 9 and Harvard, with Word, RIS and BibTeX export",
    load: () => import('@/islands/documents/CitationGenerator'),
    status: 'beta'
  },
  {
    id: 'invoice-generator',
    name: 'Invoice Generator',
    category: 'Dev',
    route: '/tools/invoice-generator',
    keywords: ['invoice', 'invoice generator', 'faktur', 'kwitansi', 'billing', 'tax', 'ppn', 'receipt', 'buat invoice', 'pdf invoice'],
    icon: FileText,
    summary: 'Create a printable invoice with tax (PPN) and save as PDF',
    load: () => import('@/islands/dev/InvoiceGenerator'),
    status: 'beta'
  },
  {
    id: 'cv-maker',
    name: 'CV Maker (ATS-friendly)',
    category: 'Documents',
    route: '/tools/cv-maker',
    keywords: ['cv maker', 'resume builder', 'ats cv', 'ats friendly resume', 'curriculum vitae', 'buat cv', 'cv ats', 'contoh cv', 'cv fresh graduate', 'daftar riwayat hidup', 'cv pdf', 'cv word', 'resume pdf'],
    icon: FileBadge,
    summary: 'Build an ATS-friendly CV with live preview and download it as PDF or Word',
    load: () => import('@/islands/documents/CvMaker'),
    status: 'beta'
  },
  {
    id: 'surat-lamaran',
    name: 'Job Application Letter',
    category: 'Documents',
    route: '/tools/surat-lamaran',
    keywords: ['surat lamaran kerja', 'surat lamaran', 'contoh surat lamaran kerja', 'surat lamaran fresh graduate', 'cover letter', 'job application letter', 'application letter', 'lamaran kerja', 'surat lamaran pdf', 'surat lamaran word'],
    icon: Mails,
    summary: 'Write a job application letter (Indonesian or English) and download it as PDF or Word',
    load: () => import('@/islands/documents/SuratLamaran'),
    status: 'beta'
  },
  {
    id: 'pdf-merge',
    name: 'Merge PDFs',
    category: 'PDF',
    route: '/tools/pdf-merge',
    keywords: ['pdf', 'merge', 'combine', 'join', 'concatenate', 'append'],
    icon: FilePlus2,
    summary: 'Combine multiple PDFs into one',
    load: () => import('@/islands/pdf/PdfMerge'),
    status: 'stable'
  },
  {
    id: 'pdf-split',
    name: 'Split PDF',
    category: 'PDF',
    route: '/tools/pdf-split',
    keywords: ['pdf', 'split', 'extract', 'pages', 'range', 'separate'],
    icon: Scissors,
    summary: 'Extract a range of pages into a new PDF',
    load: () => import('@/islands/pdf/PdfSplit'),
    status: 'stable'
  },
  {
    id: 'pdf-rotate',
    name: 'Rotate PDF',
    category: 'PDF',
    route: '/tools/pdf-rotate',
    keywords: ['pdf', 'rotate', 'turn', 'orientation', 'landscape', 'portrait'],
    icon: RotateCw,
    summary: 'Rotate every page of a PDF',
    load: () => import('@/islands/pdf/PdfRotate'),
    status: 'stable'
  },
  {
    id: 'pdf-crop',
    name: "Crop PDF Pages",
    category: 'PDF',
    route: '/tools/pdf-crop',
    keywords: ["crop pdf", "pdf cropper", "trim pdf margins", "cut pdf page", "remove white margins", "auto crop pdf", "cropbox", "potong pdf", "crop halaman pdf", "potong margin pdf", "hapus margin putih"],
    icon: Crop,
    summary: "Crop PDF pages with a drag box or margins in mm, or trim white margins automatically",
    load: () => import('@/islands/pdf/PdfCrop'),
    status: 'beta'
  },
  {
    id: 'pdf-ocr',
    name: "Searchable PDF (OCR)",
    category: 'PDF',
    route: '/tools/pdf-ocr',
    keywords: ["pdf ocr", "searchable pdf", "ocr pdf", "scanned pdf to text", "make pdf searchable", "scan to searchable pdf", "text layer", "extract text from scanned pdf", "copy text from scan", "ocr pdf hasil scan", "pdf bisa dicari", "pdf scan ke teks", "salin teks pdf scan"],
    icon: TextSelect,
    summary: "Add an invisible text layer to a scanned PDF so you can search and copy it",
    load: () => import('@/islands/pdf/PdfOcr'),
    status: 'beta'
  },
  {
    id: 'pdf-compare',
    name: "Compare PDFs",
    category: 'PDF',
    route: '/tools/pdf-compare',
    keywords: ["compare pdf", "pdf diff", "difference between two pdfs", "pdf compare online", "compare documents", "visual diff", "text diff", "contract changes", "bandingkan pdf", "perbandingan pdf", "cek perbedaan pdf", "beda dua pdf"],
    icon: GitCompare,
    summary: "Compare two PDFs side by side: word-level text changes and a visual pixel diff",
    load: () => import('@/islands/pdf/PdfCompare'),
    status: 'beta'
  },
  {
    id: 'pdf-to-image',
    name: 'PDF to Images',
    category: 'PDF',
    route: '/tools/pdf-to-image',
    keywords: ['pdf', 'image', 'png', 'render', 'convert', 'export', 'page'],
    icon: Image,
    summary: 'Render each PDF page to a PNG image',
    load: () => import('@/islands/pdf/PdfToImage'),
    status: 'stable'
  },
  {
    id: 'images-to-pdf',
    name: 'Images to PDF',
    category: 'PDF',
    route: '/tools/images-to-pdf',
    keywords: ['image', 'images', 'jpg', 'jpeg', 'png', 'pdf', 'convert', 'combine'],
    icon: FileImage,
    summary: 'Combine PNG/JPG images into a PDF',
    load: () => import('@/islands/pdf/ImagesToPdf'),
    status: 'stable'
  },
  {
    id: 'pdf-delete',
    name: 'Delete PDF Pages',
    category: 'PDF',
    route: '/tools/pdf-delete',
    keywords: ['pdf', 'delete', 'remove', 'pages', 'drop', 'trim'],
    icon: FileX,
    summary: 'Remove pages from a PDF',
    load: () => import('@/islands/pdf/PdfDelete'),
    status: 'stable'
  },
  {
    id: 'pdf-watermark',
    name: 'Watermark PDF',
    category: 'PDF',
    route: '/tools/pdf-watermark',
    keywords: ['pdf', 'watermark', 'stamp', 'confidential', 'draft', 'text'],
    icon: Stamp,
    summary: 'Add a diagonal text watermark to a PDF',
    load: () => import('@/islands/pdf/PdfWatermark'),
    status: 'stable'
  },
  {
    id: 'pdf-compress',
    name: 'Compress PDF',
    category: 'PDF',
    route: '/tools/pdf-compress',
    keywords: ['pdf', 'compress', 'shrink', 'optimize', 'reduce', 'size'],
    icon: Archive,
    summary: 'Reduce PDF file size',
    load: () => import('@/islands/pdf/PdfCompress'),
    status: 'stable'
  },
  {
    id: 'pdf-to-pdfa',
    name: 'PDF to PDF/A',
    category: 'PDF',
    route: '/tools/pdf-to-pdfa',
    keywords: ['pdf', 'pdfa', 'pdf/a', 'pdf/a-1b', 'pdf/a-2b', 'pdf/a-3b', 'archive', 'archival', 'long-term', 'ghostscript', 'convert pdf to pdf/a', 'arsip pdf', 'pdf arsip', 'konversi pdf ke pdf/a'],
    icon: FileCheck2,
    summary: 'Convert a PDF to PDF/A for archiving with Ghostscript',
    load: () => import('@/islands/pdf/PdfToPdfa'),
    needsIsolation: true,
    status: 'beta'
  },
  {
    id: 'pdf-protect',
    name: 'Protect PDF',
    category: 'PDF',
    route: '/tools/pdf-protect',
    keywords: ['pdf', 'protect', 'password', 'encrypt', 'lock', 'secure'],
    icon: Lock,
    summary: 'Add a password to a PDF (AES-256)',
    load: () => import('@/islands/pdf/PdfProtect'),
    status: 'stable'
  },
  {
    id: 'pdf-unlock',
    name: 'Unlock PDF',
    category: 'PDF',
    route: '/tools/pdf-unlock',
    keywords: ['pdf', 'unlock', 'password', 'decrypt', 'remove', 'unprotect'],
    icon: Unlock,
    summary: 'Remove a password from a PDF',
    load: () => import('@/islands/pdf/PdfUnlock'),
    status: 'stable'
  },
  {
    id: 'pdf-repair',
    name: 'Repair PDF',
    category: 'PDF',
    route: '/tools/pdf-repair',
    keywords: ['pdf', 'repair', 'fix', 'recover', 'damaged', 'corrupt', 'broken', 'restore', 'rebuild'],
    icon: Wrench,
    summary: 'Fix a damaged PDF so it opens again (client-side)',
    load: () => import('@/islands/pdf/PdfRepair'),
    status: 'beta'
  },
  {
    id: 'image-convert',
    name: 'Image Converter',
    category: 'Image',
    route: '/tools/image-convert',
    keywords: ['image', 'convert', 'png', 'jpg', 'jpeg', 'webp', 'format'],
    icon: Replace,
    summary: 'Convert images between PNG, JPEG, and WebP',
    load: () => import('@/islands/image/ImageConvert'),
    status: 'stable'
  },
  {
    id: 'pas-foto',
    name: 'Pas Foto Maker',
    category: 'Image',
    route: '/tools/pas-foto',
    keywords: ['pas foto', 'pasfoto', 'id photo', 'passport photo', '2x3', '3x4', '4x6', 'foto ktp', 'print', 'background'],
    icon: Contact,
    summary: 'Make print-ready 2x3, 3x4 & 4x6 ID photos with a clean background',
    load: () => import('@/islands/image/PasFoto'),
    status: 'beta'
  },
  {
    id: 'image-heic-to-jpg',
    name: 'HEIC to JPG',
    category: 'Image',
    route: '/tools/image-heic-to-jpg',
    keywords: ['heic', 'heif', 'jpg', 'jpeg', 'convert', 'iphone', 'photo', 'apple'],
    icon: ImageDown,
    summary: 'Convert iPhone HEIC/HEIF photos to JPG',
    load: () => import('@/islands/image/HeicToJpg'),
    status: 'beta'
  },
  {
    id: 'raw-to-image',
    name: 'Camera RAW to JPG/PNG',
    category: 'Image',
    route: '/tools/raw-to-image',
    keywords: ['raw', 'camera raw', 'dng', 'arw', 'cr2', 'cr3', 'nef', 'orf', 'raf', 'rw2', 'jpg', 'jpeg', 'png', 'convert', 'libraw', 'dcraw', 'sony', 'canon', 'nikon', 'samsung expert raw', 'foto raw', 'konversi raw', 'ubah raw ke jpg'],
    icon: Aperture,
    summary: 'Convert Camera RAW photos (DNG, ARW, CR2, NEF…) to JPG or PNG',
    load: () => import('@/islands/image/RawToImage'),
    needsIsolation: true,
    status: 'beta'
  },
  {
    id: 'image-viewer',
    name: 'Image Viewer & Metadata',
    category: 'Image',
    route: '/tools/image-viewer',
    keywords: ['image', 'viewer', 'metadata', 'exif', 'ico', 'favicon', 'dimensions', 'inspect'],
    icon: Eye,
    summary: 'View any image with dimensions, EXIF, and ICO sizes',
    load: () => import('@/islands/image/ImageViewer'),
    status: 'stable'
  },
  {
    id: 'svg-viewer',
    name: 'SVG Viewer & Converter',
    category: 'Image',
    route: '/tools/svg-viewer',
    keywords: ['svg', 'viewer', 'vector', 'rasterize', 'convert', 'png', 'jpeg', 'webp'],
    icon: FileImage,
    summary: 'View SVG files and export them as PNG, JPEG, or WebP',
    load: () => import('@/islands/image/SvgViewer'),
    status: 'stable'
  },
  {
    id: 'monochrome',
    name: 'Black/White & Monochrome',
    category: 'Image',
    route: '/tools/monochrome',
    keywords: ['monochrome', 'grayscale', 'greyscale', 'black and white', 'black white', 'bw', 'threshold', 'dither', 'desaturate'],
    icon: Contrast,
    summary: 'Convert images to grayscale, black & white, or dithered',
    load: () => import('@/islands/image/Monochrome'),
    status: 'stable'
  },
  {
    id: 'image-compress',
    name: 'Image Compressor',
    category: 'Image',
    route: '/tools/image-compress',
    keywords: ['image', 'compress', 'shrink', 'optimize', 'reduce', 'size', 'webp', 'jpeg'],
    icon: Minimize2,
    summary: 'Shrink image file size by re-encoding',
    load: () => import('@/islands/image/ImageCompress'),
    status: 'stable'
  },
  {
    id: 'gif-editor',
    name: "GIF Editor",
    category: 'Image',
    route: '/tools/gif-editor',
    keywords: ["gif editor", "compress gif", "gif compressor", "optimize gif", "resize gif", "crop gif", "trim gif", "gif speed", "reverse gif", "gif loop", "reduce gif size", "make gif smaller", "kompres gif", "perkecil gif", "edit gif", "potong gif", "ubah ukuran gif", "percepat gif", "gif mundur"],
    icon: Clapperboard,
    summary: "Compress, resize, crop, trim, speed up or reverse an animated GIF with a live preview",
    load: () => import('@/islands/image/GifEditor'),
    status: 'beta'
  },
  {
    id: 'image-resize',
    name: 'Image Resizer',
    category: 'Image',
    route: '/tools/image-resize',
    keywords: ['image', 'resize', 'scale', 'dimensions', 'width', 'height', 'pixels'],
    icon: Maximize2,
    summary: 'Resize an image to exact pixel dimensions',
    load: () => import('@/islands/image/ImageResize'),
    status: 'stable'
  },
  {
    id: 'image-rotate',
    name: "Rotate & Flip Image",
    category: 'Image',
    route: '/tools/image-rotate',
    keywords: ["rotate image", "rotate photo", "flip image", "mirror image", "rotate picture 90 degrees", "straighten photo", "turn photo upright", "sideways photo", "upside down photo", "rotate jpg", "flip photo horizontal", "batch rotate images", "tilt image", "putar foto", "putar gambar", "balik foto", "cermin foto", "mirror foto", "foto miring", "luruskan foto", "rotasi gambar", "foto terbalik"],
    icon: FlipHorizontal,
    summary: "Rotate photos by 90° or any angle, straighten, mirror or flip them, one or many at once",
    load: () => import('@/islands/image/ImageRotate'),
    status: 'beta'
  },
  {
    id: 'image-round',
    name: "Circle Cropper & Rounded Corners",
    category: 'Image',
    route: '/tools/image-round',
    keywords: ["circle crop", "crop image to circle", "round image", "rounded corners image", "round profile picture", "circle photo", "oval crop", "transparent circle png", "round corners online", "avatar maker", "logo circle", "image border", "potong foto bulat", "crop bulat", "foto bulat", "foto profil bulat", "foto lingkaran", "sudut membulat", "gambar bulat transparan", "crop lingkaran", "bingkai foto bulat"],
    icon: CircleDashed,
    summary: "Crop photos to a circle, oval or rounded corners with a transparent background and border",
    load: () => import('@/islands/image/ImageRound'),
    status: 'beta'
  },
  {
    id: 'image-to-svg',
    name: "Image to SVG Converter (Vectorize)",
    category: 'Image',
    route: '/tools/image-to-svg',
    keywords: ["image to svg", "png to svg", "jpg to svg", "vectorize image", "vectorizer", "image tracer", "convert logo to svg", "raster to vector", "image to vector", "trace image", "signature to svg", "svg for cricut", "cut file", "logo vector", "gambar ke svg", "png ke svg", "jpg ke svg", "ubah gambar jadi vektor", "vektor logo", "konversi logo ke vektor", "tracing gambar", "tanda tangan svg"],
    icon: Spline,
    summary: "Trace logos, icons and line art into real SVG vector shapes with colour, smoothing and speck controls",
    load: () => import('@/islands/image/ImageToSvg'),
    status: 'beta'
  },
  {
    id: 'svg-to-png',
    name: "SVG to PNG Converter",
    category: 'Image',
    route: '/tools/svg-to-png',
    keywords: ["svg to png", "svg to jpg", "svg to webp", "convert svg", "svg converter", "export svg", "rasterize svg", "svg to image", "svg to transparent png", "svgz", "high resolution png from svg", "batch svg to png", "icon to png", "svg ke png", "svg ke jpg", "ubah svg ke png", "konversi svg", "svg jadi gambar", "svg transparan ke png"],
    icon: FileSymlink,
    summary: "Convert SVG files to PNG, JPG or WebP at any size, with a transparent or coloured background",
    load: () => import('@/islands/image/SvgToPng'),
    status: 'beta'
  },
  {
    id: 'photo-to-sketch',
    name: "Photo to Sketch",
    category: 'Image',
    route: '/tools/photo-to-sketch',
    keywords: ["photo to sketch", "picture to sketch", "pencil sketch", "photo to drawing", "photo to cartoon", "cartoon filter", "line drawing from photo", "ink drawing", "posterize", "coloring page from photo", "sketch effect", "image to line art", "foto jadi sketsa", "foto ke sketsa", "sketsa wajah", "foto jadi kartun", "efek pensil", "foto jadi lukisan", "gambar garis dari foto", "halaman mewarnai dari foto"],
    icon: Brush,
    summary: "Turn a photo into a pencil sketch, ink drawing, cartoon or poster with sliders and a live preview",
    load: () => import('@/islands/image/PhotoToSketch'),
    status: 'beta'
  },
  {
    id: 'gif-maker',
    name: "GIF Maker (Images to GIF)",
    category: 'Image',
    route: '/tools/gif-maker',
    keywords: ["gif maker", "images to gif", "photos to gif", "jpg to gif", "png to gif", "create gif", "animated gif maker", "make a gif from pictures", "slideshow gif", "frames to gif", "stop motion gif", "boomerang gif", "gif creator", "buat gif", "foto ke gif", "gambar ke gif", "foto jadi gif", "jpg ke gif", "png ke gif", "gif bergerak", "pembuat gif", "slideshow foto gif"],
    icon: Clapperboard,
    summary: "Make an animated GIF from pictures: order, time per picture, size, loops and the real file size",
    load: () => import('@/islands/image/GifMaker'),
    status: 'beta'
  },
  {
    id: 'dpi-changer',
    name: "Change Image DPI",
    category: 'Image',
    route: '/tools/dpi-changer',
    keywords: ["change dpi", "dpi converter", "image dpi", "300 dpi", "convert to 300 dpi", "dpi changer", "ppi", "photo dpi", "dpi for print", "check image dpi", "print size calculator", "pixels to cm", "resolution for printing", "ubah dpi", "dpi foto", "foto 300 dpi", "cek dpi foto", "mengubah dpi", "resolusi cetak", "ukuran cetak foto", "piksel ke cm"],
    icon: Ruler,
    summary: "Set the DPI of JPG and PNG files to 72, 150, 300 or any number without losing quality, and work out print sizes",
    load: () => import('@/islands/image/DpiChanger'),
    status: 'beta'
  },
  {
    id: 'social-image-resize',
    name: 'Social Media Image Resizer',
    category: 'Image',
    route: '/tools/social-image-resize',
    keywords: ['social media image resizer', 'instagram size', 'youtube thumbnail size', 'story size', 'facebook cover', 'twitter image', 'linkedin banner', 'resize for social'],
    icon: Scaling,
    summary: 'Resize images to exact Instagram/YouTube/TikTok sizes',
    load: () => import('@/islands/image/SocialResize'),
    status: 'beta'
  },
  {
    id: 'image-palette',
    name: 'Image Color Palette',
    category: 'Image',
    route: '/tools/image-palette',
    keywords: ['color palette from image', 'extract colors', 'image colors', 'dominant colors', 'color picker from image', 'hex codes', 'palette generator'],
    icon: Palette,
    summary: 'Extract the dominant color palette (hex) from an image',
    load: () => import('@/islands/image/ImagePalette'),
    status: 'beta'
  },
  {
    id: 'image-annotate',
    name: 'Image Annotator',
    category: 'Image',
    route: '/tools/image-annotate',
    keywords: ['image', 'annotate', 'screenshot', 'markup', 'draw', 'arrow', 'blur', 'highlight', 'text', 'rectangle', 'edit'],
    icon: PenTool,
    summary: 'Annotate a screenshot: arrows, text, shapes, highlighter, blur',
    load: () => import('@/islands/image/ImageAnnotate'),
    status: 'stable'
  },
  {
    id: 'image-crop',
    name: 'Image Cropper',
    category: 'Image',
    route: '/tools/image-crop',
    keywords: ['image', 'crop', 'trim', 'cut', 'selection', 'region'],
    icon: Crop,
    summary: 'Crop an image by dragging a selection',
    load: () => import('@/islands/image/ImageCrop'),
    status: 'stable'
  },
  {
    id: 'image-watermark',
    name: 'Image Watermark',
    category: 'Image',
    route: '/tools/image-watermark',
    keywords: ['image', 'watermark', 'text', 'stamp', 'copyright', 'overlay'],
    icon: Droplet,
    summary: 'Add a text watermark to an image',
    load: () => import('@/islands/image/ImageWatermark'),
    status: 'stable'
  },
  {
    id: 'twibbon-maker',
    name: 'Twibbon Maker',
    category: 'Image',
    route: '/tools/twibbon-maker',
    keywords: ['twibbon', 'buat twibbon', 'twibbon maker', 'bingkai foto', 'frame foto', 'photo frame', 'profile frame', 'campaign frame', 'pasang twibbon', 'twibbon online', 'overlay', 'png frame'],
    icon: Frame,
    summary: 'Put your photo behind a twibbon frame; drag, zoom, rotate, download or share',
    load: () => import('@/islands/image/TwibbonMaker'),
    status: 'beta'
  },
  {
    id: 'meme-generator',
    name: 'Meme Generator',
    category: 'Image',
    route: '/tools/meme-generator',
    keywords: ['meme', 'meme generator', 'caption', 'top text', 'bottom text', 'impact', 'buat meme', 'image macro'],
    icon: Sticker,
    summary: 'Add classic top/bottom captions to an image',
    load: () => import('@/islands/image/MemeGenerator'),
    status: 'beta'
  },
  {
    id: 'photo-collage',
    name: 'Photo Collage Maker',
    category: 'Image',
    route: '/tools/photo-collage',
    keywords: ['photo collage', 'collage maker', 'picture collage', 'combine photos', 'photo grid', 'image collage', 'merge photos grid'],
    icon: Grid3x3,
    summary: 'Combine several photos into one grid collage',
    load: () => import('@/islands/image/PhotoCollage'),
    status: 'beta'
  },
  {
    id: 'color-blindness-sim',
    name: 'Color Blindness Simulator',
    category: 'Image',
    route: '/tools/color-blindness-sim',
    keywords: ['color blindness', 'colour blind', 'protanopia', 'deuteranopia', 'tritanopia', 'accessibility', 'a11y', 'cvd', 'simulator', 'buta warna'],
    icon: Glasses,
    summary: 'Preview an image as seen with colour-vision deficiencies',
    load: () => import('@/islands/image/ColorBlindSim'),
    status: 'beta'
  },
  {
    id: 'scan-deskew',
    name: 'Scan Deskew & Crop',
    category: 'Image',
    route: '/tools/scan-deskew',
    keywords: ['deskew', 'perspective', 'crop', 'straighten', 'document scan', 'scanner', 'auto crop', 'luruskan', 'pindai dokumen'],
    icon: Scan,
    summary: 'Straighten and crop a photo of a document (perspective fix)',
    load: () => import('@/islands/image/DeskewTool'),
    status: 'beta'
  },
  {
    id: 'image-stamp',
    name: 'Image Stamp',
    category: 'Image',
    route: '/tools/image-stamp',
    keywords: ['image', 'stamp', 'confidential', 'paid', 'draft', 'approved', 'rubber stamp', 'status', 'mark'],
    icon: Stamp,
    summary: 'Stamp CONFIDENTIAL, PAID and other status marks onto an image',
    load: () => import('@/islands/image/ImageStamp'),
    status: 'beta'
  },
  {
    id: 'image-qr',
    name: 'Add QR to Image',
    category: 'Image',
    route: '/tools/image-qr',
    keywords: ['image', 'qr', 'qrcode', 'qr code', 'overlay', 'corner', 'url', 'link', 'add'],
    icon: QrCode,
    summary: 'Overlay a QR code onto a corner of an image',
    load: () => import('@/islands/image/ImageQr'),
    status: 'beta'
  },
  {
    id: 'image-merge',
    name: 'Merge Images',
    category: 'Image',
    route: '/tools/image-merge',
    keywords: ['image', 'merge', 'combine', 'join', 'stack', 'collage', 'concatenate', 'stitch', 'vertical', 'horizontal'],
    icon: Combine,
    summary: 'Combine multiple images into one, vertically or horizontally',
    load: () => import('@/islands/image/ImageMerge'),
    status: 'stable'
  },
  {
    id: 'image-upscale',
    name: 'Image Upscaler',
    category: 'Image',
    route: '/tools/image-upscale',
    keywords: ['upscale', 'enlarge', 'super resolution', 'esrgan', 'ai', 'resize', 'sharpen', 'hd', '2x', '4x'],
    icon: Scaling,
    summary: 'Enlarge images 2–4× with on-device AI (ESRGAN)',
    load: () => import('@/islands/image/ImageUpscale'),
    status: 'stable'
  },
  {
    id: 'image-object-remove',
    name: 'Object Remover',
    category: 'Image',
    route: '/tools/image-object-remove',
    keywords: ['object', 'remove', 'remover', 'inpaint', 'inpainting', 'lama', 'erase', 'cleanup', 'ai', 'magic'],
    icon: Wand2,
    summary: 'Paint over an object and erase it with AI inpainting (LaMa)',
    load: () => import('@/islands/image/ObjectRemove'),
    status: 'experimental'
  },
  {
    id: 'image-portrait-blur',
    name: 'Portrait Blur',
    category: 'Image',
    route: '/tools/image-portrait-blur',
    keywords: ['portrait', 'bokeh', 'background', 'blur', 'depth', 'subject', 'ai', 'photo'],
    icon: Aperture,
    summary: 'Keep the subject sharp and blur the background (bokeh)',
    load: () => import('@/islands/image/PortraitBlur'),
    status: 'stable'
  },
  {
    id: 'image-face-blur',
    name: 'Face Blur',
    category: 'Image',
    route: '/tools/image-face-blur',
    keywords: ['face', 'blur', 'anonymize', 'privacy', 'redact', 'hide', 'pixelate', 'ai', 'detect'],
    icon: ScanFace,
    summary: 'Auto-detect and hide faces with on-device AI',
    load: () => import('@/islands/image/FaceBlur'),
    status: 'stable'
  },
  {
    id: 'image-ocr',
    name: 'Image to Text (OCR)',
    category: 'Image',
    route: '/tools/image-ocr',
    keywords: ['ocr', 'receipt', 'scan', 'text', 'extract', 'recognize', 'read', 'document'],
    icon: ScanText,
    summary: 'Extract text from an image or PDF with on-device AI',
    load: () => import('@/islands/image/ImageOcr'),
    status: 'beta'
  },
  {
    id: 'image-receipt-scanner',
    name: 'Receipt Scanner',
    category: 'Image',
    route: '/tools/image-receipt-scanner',
    keywords: ['receipt', 'scanner', 'expense', 'invoice', 'ocr', 'extract', 'total', 'merchant'],
    icon: Receipt,
    summary: 'Pull merchant, date, and totals from a receipt on-device',
    load: () => import('@/islands/image/ReceiptScanner'),
    status: 'beta'
  },
  {
    id: 'camera-capture',
    name: 'Camera Capture',
    category: 'Image',
    route: '/tools/camera-capture',
    keywords: ['camera', 'webcam', 'photo', 'capture', 'snap', 'take picture', 'scan'],
    icon: Webcam,
    summary: 'Take a photo with your webcam or phone camera',
    load: () => import('@/islands/image/CameraTool'),
    status: 'beta'
  },
  {
    id: 'image-bg-remove',
    name: 'Background Remover',
    category: 'Image',
    route: '/tools/image-bg-remove',
    keywords: ['background', 'remove', 'remover', 'cutout', 'transparent', 'ai', 'isnet', 'subject', 'segment'],
    icon: Sparkles,
    summary: 'Remove an image background with on-device AI',
    load: () => import('@/islands/image/BackgroundRemove'),
    status: 'stable'
  },
  {
    id: 'image-scrub',
    name: 'Image Metadata Scrubber',
    category: 'Image',
    route: '/tools/image-scrub',
    keywords: ['image', 'exif', 'metadata', 'gps', 'location', 'strip', 'remove', 'privacy', 'scrub'],
    icon: Eraser,
    summary: 'Remove EXIF, GPS, and all metadata from an image',
    load: () => import('@/islands/image/ImageScrub'),
    status: 'stable'
  },
  {
    id: 'file-transfer',
    name: 'P2P File Transfer',
    category: 'Network',
    route: '/tools/file-transfer',
    keywords: ['file', 'transfer', 'send', 'share', 'p2p', 'peer to peer', 'webrtc', 'direct', 'device to device'],
    icon: Send,
    summary: 'Send a file directly to another device, peer-to-peer',
    load: () => import('@/islands/files/FileTransfer'),
    status: 'beta'
  },
  {
    id: 'speed-test',
    name: "Internet Speed Test",
    category: 'Network',
    route: '/tools/speed-test',
    keywords: ["speed test", "internet speed test", "speedtest", "wifi speed", "ping test", "latency", "jitter", "download speed", "upload speed", "cek kecepatan internet", "tes kecepatan internet", "what is my ip"],
    icon: Gauge,
    summary: "Test download, upload, ping and jitter (Cloudflare's network)",
    load: () => import('@/islands/network/SpeedTest'),
    status: 'beta'
  },
  {
    id: 'my-ip',
    name: "What Is My IP",
    category: 'Network',
    route: '/tools/my-ip',
    keywords: ["what is my ip", "my ip", "my ip address", "ip address", "public ip", "ipv4", "ipv6", "ip lookup", "asn", "isp", "cek ip", "cek ip saya", "ip saya", "alamat ip", "ip publik", "berapa ip saya"],
    icon: MapPin,
    summary: "See your public IP address, IPv4 or IPv6, provider (ASN) and approximate location",
    load: () => import('@/islands/network/MyIp'),
    status: 'beta'
  },
  {
    id: 'dns-lookup',
    name: "DNS Lookup & Propagation",
    category: 'Network',
    route: '/tools/dns-lookup',
    keywords: ["dns lookup", "dns checker", "dns propagation", "check dns", "mx lookup", "txt record", "spf", "dmarc", "nslookup", "dig", "reverse dns", "ptr", "cname", "aaaa", "caa", "srv", "cek dns", "cek propagasi dns", "cek record dns", "cek mx"],
    icon: Signpost,
    summary: "Look up A, AAAA, MX, TXT, NS and more records and compare resolvers around the world",
    load: () => import('@/islands/network/DnsLookup'),
    status: 'beta'
  },
  {
    id: 'ssl-checker',
    name: "SSL Certificate Checker",
    category: 'Network',
    route: '/tools/ssl-checker',
    keywords: ["ssl checker", "ssl certificate checker", "check ssl", "tls certificate", "https certificate", "certificate expiry", "ssl expiry date", "certificate transparency", "crt.sh", "pem decoder", "x509 decoder", "certificate decoder", "san", "cek ssl", "cek sertifikat ssl", "sertifikat https", "ssl kedaluwarsa"],
    icon: LockKeyhole,
    summary: "Check a site's SSL certificate expiry, issuer and names, its CT log history, or decode a PEM",
    load: () => import('@/islands/network/SslChecker'),
    status: 'beta'
  },
  {
    id: 'video-call',
    name: 'Video Call',
    category: 'Network',
    route: '/tools/video-call',
    keywords: ['video', 'call', 'chat', 'webrtc', 'p2p', 'peer to peer', 'meeting', 'screen share', 'camera', 'conference'],
    icon: Video,
    summary: 'Peer-to-peer video call with screen sharing and chat',
    load: () => import('@/islands/network/VideoCall'),
    status: 'beta'
  },
  {
    id: 'screen-share',
    name: 'Screen Share',
    category: 'Network',
    route: '/tools/screen-share',
    keywords: ['screen share', 'share screen', 'screen sharing', 'remote', 'view screen', 'webrtc', 'p2p', 'peer to peer', 'support', 'present', 'desktop'],
    icon: MonitorUp,
    summary: 'Share your screen with one viewer by link — you approve, P2P',
    load: () => import('@/islands/network/ScreenShare'),
    status: 'beta'
  },
  {
    id: 'optical-transfer',
    name: 'Optical File Transfer',
    category: 'Network',
    route: '/tools/optical-transfer',
    keywords: ['optical', 'qr', 'transfer', 'beam', 'camera', 'screen', 'offline', 'air-gap', 'no network', 'fountain', 'file'],
    icon: ScanLine,
    summary: 'Beam a file device-to-device with QR codes — no network at all',
    load: () => import('@/islands/network/OpticalTransfer'),
    status: 'beta'
  },
  {
    id: 'coord-convert',
    name: 'Coordinate Converter',
    category: 'Maps',
    route: '/tools/coord-convert',
    keywords: ['coordinate', 'gps', 'latitude', 'longitude', 'dms', 'utm', 'geohash', 'convert', 'lat', 'lng', 'map'],
    icon: Compass,
    summary: 'Convert GPS coordinates between DD, DMS, UTM and geohash',
    load: () => import('@/islands/maps/CoordConvert'),
    status: 'beta'
  },
  {
    id: 'map-explorer',
    name: 'Map Explorer',
    category: 'Maps',
    route: '/tools/map-explorer',
    keywords: ['map', 'maps', 'explore', 'search', 'place', 'coordinates', 'measure', 'distance', 'openstreetmap', 'pin', 'location'],
    icon: Map,
    summary: 'Search places, drop a pin for coordinates, and measure distance',
    load: () => import('@/islands/maps/MapExplorer'),
    status: 'beta'
  },
  {
    id: 'geo-viewer',
    name: 'GeoJSON / GPX / KML Viewer',
    category: 'Maps',
    route: '/tools/geo-viewer',
    keywords: ['geojson', 'gpx', 'kml', 'viewer', 'map', 'gps', 'track', 'route', 'geo', 'features'],
    icon: Waypoints,
    summary: 'View GeoJSON, GPX and KML files on a map — stays on your device',
    load: () => import('@/islands/maps/GeoViewer'),
    status: 'beta'
  },
  {
    id: 'static-map',
    name: 'Static Map Maker',
    category: 'Maps',
    route: '/tools/static-map',
    keywords: ['static', 'map', 'image', 'png', 'export', 'screenshot', 'snapshot', 'download', 'openstreetmap'],
    icon: ImageDown,
    summary: 'Frame a map and export it as a PNG image',
    load: () => import('@/islands/maps/StaticMap'),
    status: 'beta'
  },
  {
    id: 'file-crypt',
    name: 'File Encrypt / Decrypt',
    category: 'Files',
    route: '/tools/file-crypt',
    keywords: ['file', 'encrypt', 'decrypt', 'password', 'aes', 'aes-256', 'lock', 'secure', 'protect', 'crypto'],
    icon: ShieldCheck,
    summary: 'Password-encrypt any file with AES-256 (client-side)',
    load: () => import('@/islands/files/FileCrypt'),
    status: 'stable'
  },
  {
    id: 'legacy-letter',
    name: 'Digital Legacy Letter',
    category: 'Legacy',
    route: '/tools/legacy-letter',
    keywords: ['legacy', 'will', 'digital will', 'surat wasiat', 'wasiat', 'password', 'inheritance', 'family', 'encrypt', 'in case i die', 'dead man switch', 'secret', 'shamir'],
    icon: ScrollText,
    summary: 'Encrypt a private letter of passwords & final words for your family',
    load: () => import('@/islands/legacy/LegacyLetter'),
    status: 'beta'
  },
  {
    id: 'zip',
    name: 'Zip / Unzip',
    category: 'Files',
    route: '/tools/zip',
    keywords: ['zip', 'unzip', 'archive', 'compress', 'extract', 'bundle', 'files', 'folder'],
    icon: FileArchive,
    summary: 'Create a .zip from files, or extract one (client-side)',
    load: () => import('@/islands/files/ZipTool'),
    status: 'stable'
  },
  {
    id: 'archive-extract',
    name: 'Archive Extractor',
    category: 'Files',
    route: '/tools/archive-extract',
    keywords: ['rar', '7z', 'tar', 'gz', 'gzip', 'bzip2', 'xz', 'zstd', 'extract', 'unarchive', 'decompress', 'archive'],
    icon: FolderArchive,
    summary: 'Extract RAR, 7z, TAR, GZ, ZIP and more (client-side)',
    load: () => import('@/islands/files/ArchiveExtract'),
    status: 'stable'
  },
  {
    id: 'file-split',
    name: 'File Split / Join',
    category: 'Files',
    route: '/tools/file-split',
    keywords: ['split', 'join', 'chunk', 'part', 'divide', 'merge', 'concatenate', 'large', 'file'],
    icon: Scissors,
    summary: 'Split a large file into parts, or rejoin them (client-side)',
    load: () => import('@/islands/files/FileSplit'),
    status: 'stable'
  },
  {
    id: 'font-convert',
    name: 'Font Converter',
    category: 'Files',
    route: '/tools/font-convert',
    keywords: ['font', 'convert font', 'ttf', 'otf', 'woff', 'woff2', 'webfont', 'web font', 'subset', 'font subset', 'pyftsubset', 'fonttools', 'truetype', 'opentype', 'konversi font', 'ubah font', 'font web'],
    icon: Type,
    summary: 'Convert fonts between TTF, OTF, WOFF and WOFF2, with optional subsetting',
    load: () => import('@/islands/files/FontConvert'),
    needsIsolation: true,
    status: 'beta'
  },
  {
    id: 'hash',
    name: 'Hash File',
    category: 'Dev',
    route: '/tools/hash',
    keywords: ['hash', 'sha', 'sha256', 'sha-256', 'checksum', 'generate', 'file', 'digest'],
    icon: Hash,
    summary: 'Generate a SHA-256 hash of a file',
    load: () => import('@/islands/dev/HashFile'),
    status: 'stable'
  },
  {
    id: 'video-to-gif',
    name: 'Video → GIF',
    category: 'Media',
    route: '/tools/video-to-gif',
    keywords: ['video', 'gif', 'convert', 'animated', 'mp4', 'webm', 'clip', 'ffmpeg'],
    icon: Film,
    summary: 'Turn a video clip into an animated GIF (client-side)',
    load: () => import('@/islands/media/VideoToGif'),
    status: 'stable'
  },
  {
    id: 'voice-to-text',
    name: 'Voice to Text',
    category: 'Media',
    route: '/tools/voice-to-text',
    keywords: ['voice', 'speech', 'transcribe', 'transcription', 'whisper', 'whistle', 'audio to text', 'dictation', 'live dictation', 'subtitles', 'srt', 'vtt', 'stt'],
    icon: Mic,
    summary: 'Transcribe speech on-device, with live dictation and SRT/VTT export',
    load: () => import('@/islands/media/VoiceToText'),
    status: 'beta'
  },
  {
    id: 'text-to-speech',
    name: 'Text to Speech',
    category: 'Media',
    route: '/tools/text-to-speech',
    keywords: ['text to speech', 'tts', 'read aloud', 'speak text', 'voice', 'narrate', 'teks ke suara', 'baca teks', 'speech synthesis'],
    icon: Speech,
    summary: 'Read text aloud with your browser’s built-in voices',
    load: () => import('@/islands/media/TextToSpeech'),
    status: 'beta'
  },
  {
    id: 'live-captions',
    name: 'Live Captions',
    category: 'Media',
    route: '/tools/live-captions',
    keywords: ['live captions', 'captions', 'subtitles', 'speech to text', 'accessibility', 'hard of hearing', 'teks langsung', 'transkrip langsung'],
    icon: Subtitles,
    summary: 'Large live captions of spoken speech (uses browser speech recognition)',
    load: () => import('@/islands/media/LiveCaptions'),
    status: 'beta'
  },
  {
    id: 'teleprompter',
    name: 'Teleprompter',
    category: 'Media',
    route: '/tools/teleprompter',
    keywords: ['teleprompter', 'autocue', 'prompter', 'script', 'scroll', 'speech', 'voice', 'youtube', 'anchor', 'presenter'],
    icon: ScrollText,
    summary: 'Read a script on-screen with auto-scroll, voice-tracking, mirror mode and a camera preview',
    load: () => import('@/islands/media/Teleprompter'),
    status: 'beta'
  },
  {
    id: 'video-convert',
    name: 'Video Converter',
    category: 'Media',
    route: '/tools/video-convert',
    keywords: ['video', 'convert', 'compress', 'trim', 'cut', 'resize', 'mp4', 'webm', 'mov', 'transcode', 'ffmpeg'],
    icon: FileVideo,
    summary: 'Convert, compress, trim or resize video (client-side)',
    load: () => import('@/islands/media/VideoConvert'),
    status: 'stable'
  },
  {
    id: 'media-info',
    name: "Media Info",
    category: 'Media',
    route: '/tools/media-info',
    keywords: ["media info", "mediainfo", "video info", "codec", "bitrate", "frame rate", "fps", "resolution", "metadata", "probe", "ffprobe", "rotation", "sample rate", "tags"],
    icon: FileSearch,
    summary: "See a video or audio file's codecs, resolution, frame rate, bitrate and tags",
    load: () => import('@/islands/media/MediaInfo'),
    status: 'beta'
  },
  {
    id: 'video-frames',
    name: "Video Frame Grabber",
    category: 'Media',
    route: '/tools/video-frames',
    keywords: ["video frame", "frame grabber", "frame from url", "screen capture frames", "screenshot from video", "extract frames", "video to image", "video to png", "video to jpg", "thumbnail", "still", "capture frame"],
    icon: ImageDown,
    summary: "Save a still frame from a video, a video link or another tab as PNG, JPG or WebP \u2014 or one every N seconds",
    load: () => import('@/islands/media/VideoFrames'),
    status: 'beta'
  },
  {
    id: 'video-rotate',
    name: "Rotate Video",
    category: 'Media',
    route: '/tools/video-rotate',
    keywords: ["rotate video", "video rotation", "turn video", "flip video", "mirror video", "sideways video", "upside down video", "portrait", "landscape", "90 degrees", "without re-encoding"],
    icon: RotateCw,
    summary: "Rotate a video 90/180/270\u00b0 without re-encoding",
    load: () => import('@/islands/media/VideoRotate'),
    status: 'beta'
  },
  {
    id: 'video-audio-replace',
    name: "Remove or Replace Audio",
    category: 'Media',
    route: '/tools/video-audio-replace',
    keywords: ["remove audio from video", "mute video", "replace audio", "add music to video", "change video sound", "silent video", "swap audio", "background music", "dub", "remove sound from video", "mute video online", "strip audio", "delete audio from video", "video without sound", "hapus suara video", "hilangkan suara video", "video tanpa suara", "bisukan video", "ganti suara video", "tambah musik ke video"],
    icon: AudioLines,
    summary: "Mute a video or replace its audio with another file",
    load: () => import('@/islands/media/AudioReplace'),
    status: 'beta'
  },
  {
    id: 'hls-to-mp4',
    name: "HLS / TS to MP4",
    category: 'Media',
    route: '/tools/hls-to-mp4',
    keywords: ["hls to mp4", "m3u8 to mp4", "ts to mp4", "join ts files", "merge ts segments", "mpeg-ts", "stream to mp4", "convert ts", "m3u8 downloader"],
    icon: ListVideo,
    summary: "Join .ts segments or an .m3u8 stream into one MP4 without re-encoding",
    load: () => import('@/islands/media/HlsToMp4'),
    status: 'beta'
  },
  {
    id: 'video-merge',
    name: "Merge Videos",
    category: 'Media',
    route: '/tools/video-merge',
    keywords: ["merge videos", "join videos", "combine videos", "video joiner", "video merger", "concatenate video", "gabung video", "menggabungkan video", "satukan video"],
    icon: Combine,
    summary: "Join video clips into one \u2014 lossless when they share a format",
    load: () => import('@/islands/media/VideoMerge'),
    status: 'beta'
  },
  {
    id: 'audio-merge',
    name: "Merge Audio / MP3",
    category: 'Media',
    route: '/tools/audio-merge',
    keywords: ["merge audio", "merge mp3", "join mp3", "combine audio", "audio joiner", "mp3 joiner", "concatenate audio", "crossfade", "join songs", "gabung audio", "gabung mp3", "menggabungkan lagu", "satukan audio"],
    icon: ListMusic,
    summary: "Join audio files into one MP3, M4A or WAV with an optional gap or crossfade",
    load: () => import('@/islands/media/AudioMerge'),
    status: 'beta'
  },
  {
    id: 'photo-slideshow',
    name: "Photo to Video (Slideshow)",
    category: 'Media',
    route: '/tools/photo-slideshow',
    keywords: ["photo to video", "slideshow maker", "pictures to video", "images to mp4", "photo slideshow", "reels", "tiktok", "story video", "video from photos", "foto jadi video", "bikin video dari foto", "slideshow foto", "foto ke video", "video dari foto"],
    icon: Clapperboard,
    summary: "Turn photos into an MP4 slideshow with crossfades and music, sized for Reels, TikTok or Stories",
    load: () => import('@/islands/media/PhotoSlideshow'),
    status: 'beta'
  },
  {
    id: 'video-crop',
    name: "Crop Video",
    category: 'Media',
    route: '/tools/video-crop',
    keywords: ["crop video", "video cropper", "9:16", "vertical video", "tiktok", "reels", "shorts", "instagram", "square video", "1:1", "4:5", "potong video", "crop video online"],
    icon: Crop,
    summary: "Crop a video to any area, or to 9:16, 1:1 or 4:5 for social media",
    load: () => import('@/islands/media/VideoCrop'),
    status: 'beta'
  },
  {
    id: 'video-speed',
    name: "Change Video Speed",
    category: 'Media',
    route: '/tools/video-speed',
    keywords: ["change video speed", "speed up video", "slow down video", "slow motion", "slow mo", "fast forward video", "video speed changer", "timelapse", "2x video", "percepat video", "perlambat video", "ubah kecepatan video", "video slow motion", "video lambat", "video cepat"],
    icon: FastForward,
    summary: "Speed up or slow down a video from 0.25× to 4× and keep the sound natural",
    load: () => import('@/islands/media/VideoSpeed'),
    status: 'beta'
  },
  {
    id: 'video-subtitle',
    name: "Add Subtitles to Video",
    category: 'Media',
    route: '/tools/video-subtitle',
    keywords: ["add subtitles to video", "burn subtitles", "hardcode subtitles", "hardsub", "srt to video", "vtt to video", "embed subtitles", "captions on video", "subtitle video", "add captions", "tambah subtitle ke video", "subtitle permanen", "gabung srt ke video", "teks video", "hardsub online"],
    icon: Subtitles,
    summary: "Burn SRT, VTT or typed subtitles into a video with your own size, colour and position",
    load: () => import('@/islands/media/VideoSubtitle'),
    status: 'beta'
  },
  {
    id: 'video-text',
    name: "Add Text or Logo to Video",
    category: 'Media',
    route: '/tools/video-text',
    keywords: ["add text to video", "watermark video", "add logo to video", "video watermark", "put text on video", "title on video", "image on video", "overlay", "brand video", "tambah teks ke video", "tambah logo ke video", "watermark video", "tulisan di video", "teks di video", "kasih watermark video"],
    icon: Stamp,
    summary: "Put a title, watermark or logo on a video, with position, opacity and time range",
    load: () => import('@/islands/media/VideoText'),
    status: 'beta'
  },
  {
    id: 'video-reverse',
    name: "Reverse & Loop Video (Boomerang)",
    category: 'Media',
    route: '/tools/video-reverse',
    keywords: ["reverse video", "play video backwards", "boomerang", "boomerang video", "loop video", "repeat video", "video loop maker", "backwards video", "rewind video", "balik video", "video mundur", "putar mundur video", "video boomerang", "ulang video", "reverse video online"],
    icon: Rewind,
    summary: "Play a clip backwards, back and forth like a Boomerang, or on repeat",
    load: () => import('@/islands/media/VideoReverse'),
    status: 'beta'
  },
  {
    id: 'audio-volume',
    name: "Volume Booster & Normalizer",
    category: 'Media',
    route: '/tools/audio-volume',
    keywords: ["volume booster", "increase volume", "make audio louder", "mp3 louder", "mp3 volume increaser", "normalize audio", "audio normalizer", "loudness", "lufs", "gain", "boost video volume", "perbesar volume", "keraskan suara", "perbesar volume mp3", "keraskan audio video", "normalisasi audio", "suara terlalu pelan"],
    icon: Volume2,
    summary: "Make audio or a video's sound louder without crackling, or normalize it to a standard loudness",
    load: () => import('@/islands/media/AudioVolume'),
    status: 'beta'
  },
  {
    id: 'audio-speed-pitch',
    name: "Change Audio Speed & Pitch",
    category: 'Media',
    route: '/tools/audio-speed-pitch',
    keywords: ["change audio speed", "pitch shifter", "change pitch", "transpose song", "slow down music", "speed up audio", "key changer", "semitones", "tempo changer", "karaoke key", "nightcore", "ubah nada lagu", "ubah kecepatan audio", "turunkan nada", "naikkan nada", "perlambat lagu", "ganti nada dasar"],
    icon: AudioWaveform,
    summary: "Change the speed and the pitch of a song separately, hear it live and save MP3, M4A or WAV",
    load: () => import('@/islands/media/AudioSpeedPitch'),
    status: 'beta'
  },
  {
    id: 'bpm-finder',
    name: "BPM Finder & Tap Tempo",
    category: 'Media',
    route: '/tools/bpm-finder',
    keywords: ["bpm finder", "bpm counter", "tap tempo", "tap bpm", "song tempo", "beats per minute", "bpm detector", "find bpm of song", "dj", "cari bpm", "bpm lagu", "hitung bpm", "deteksi bpm", "tempo lagu", "ketukan per menit"],
    icon: Drum,
    summary: "Find the tempo of a song from its file, or tap along to get the BPM",
    load: () => import('@/islands/media/BpmFinder'),
    status: 'beta'
  },
  {
    id: 'online-piano',
    name: "Online Piano",
    category: 'Media',
    route: '/tools/online-piano',
    keywords: ["online piano", "virtual piano", "piano keyboard", "play piano", "piano", "keyboard", "musical keyboard", "organ", "learn notes", "do re mi", "record piano", "piano online", "main piano", "piano virtual", "tuts piano", "keyboard musik", "belajar not"],
    icon: Piano,
    summary: "Play piano with touch, mouse or your computer keyboard, then record, replay and save it",
    load: () => import('@/islands/media/OnlinePiano'),
    status: 'beta'
  },
  {
    id: 'video-compress',
    name: 'Video Compressor',
    category: 'Media',
    route: '/tools/video-compress',
    keywords: ['compress video', 'video compressor', 'reduce video size', 'shrink video', 'compress video for whatsapp', 'compress video for discord', 'video to target size', 'mp4', 'ffmpeg', 'under 25mb', 'under 16mb'],
    icon: Shrink,
    summary: 'Compress a video to a target file size (client-side)',
    load: () => import('@/islands/media/VideoCompress'),
    status: 'beta'
  },
  {
    id: 'media-trim',
    name: 'Audio & Video Trimmer',
    category: 'Media',
    route: '/tools/media-trim',
    keywords: ['trim video', 'cut video', 'video cutter', 'mp3 cutter', 'audio trimmer', 'ringtone maker', 'cut audio', 'clip', 'ffmpeg', 'crop video length'],
    icon: Scissors,
    summary: 'Trim or cut a section from audio or video (client-side)',
    load: () => import('@/islands/media/MediaTrim'),
    status: 'beta'
  },
  {
    id: 'video-to-audio',
    name: 'Video → Audio',
    category: 'Media',
    route: '/tools/video-to-audio',
    keywords: ['video', 'audio', 'extract', 'rip', 'mp3', 'm4a', 'wav', 'opus', 'sound', 'ffmpeg'],
    icon: Music,
    summary: 'Extract the audio track from a video (client-side)',
    load: () => import('@/islands/media/VideoToAudio'),
    status: 'stable'
  },
  {
    id: 'audio-convert',
    name: 'Audio Converter',
    category: 'Media',
    route: '/tools/audio-convert',
    keywords: ['audio', 'convert', 'trim', 'mp3', 'm4a', 'wav', 'opus', 'flac', 'bitrate', 'ffmpeg'],
    icon: AudioLines,
    summary: 'Convert, re-encode or trim audio files (client-side)',
    load: () => import('@/islands/media/AudioConvert'),
    status: 'stable'
  },
  {
    id: 'screen-recorder',
    name: 'Screen Recorder',
    category: 'Media',
    route: '/tools/screen-recorder',
    keywords: ['screen', 'record', 'recorder', 'capture', 'video', 'webm', 'display', 'mic'],
    icon: MonitorPlay,
    summary: 'Record your screen, window or tab (client-side)',
    load: () => import('@/islands/media/ScreenRecorder'),
    status: 'stable'
  },
  {
    id: 'video-recorder',
    name: 'Video Recorder',
    category: 'Media',
    route: '/tools/video-recorder',
    keywords: ['video recorder', 'webcam recorder', 'record video', 'record webcam', 'camera recorder', 'record from camera', 'webcam video', 'record mic', 'online video recorder', 'record yourself'],
    icon: Video,
    summary: 'Record video from your webcam & mic — preview and download',
    load: () => import('@/islands/media/VideoRecorder'),
    status: 'beta'
  },
  {
    id: 'screenshot',
    name: 'Screenshot',
    category: 'Media',
    route: '/tools/screenshot',
    keywords: ['screenshot', 'screen', 'capture', 'crop', 'grab', 'png', 'jpg', 'display'],
    icon: Camera,
    summary: 'Capture your screen with a countdown, then crop (client-side)',
    load: () => import('@/islands/media/Screenshot'),
    status: 'stable'
  },
  {
    id: 'code-scratchpad',
    name: 'Code Scratchpad',
    category: 'Playground',
    route: '/tools/code-scratchpad',
    keywords: ['code', 'editor', 'monaco', 'vscode', 'scratchpad', 'text', 'multi-cursor'],
    icon: Code2,
    summary: 'VS Code-grade multi-file editor, on-device',
    load: () => import('@/islands/playground/CodeScratchpad'),
    status: 'stable'
  },
  {
    id: 'sqlite-playground',
    name: 'SQLite Playground',
    category: 'Playground',
    route: '/tools/sqlite-playground',
    keywords: ['sqlite', 'sql', 'database', 'db', 'query', 'table', 'index', 'ddl', 'dml', 'playground'],
    icon: Database,
    summary: 'Run SQL against an on-device SQLite database',
    load: () => import('@/islands/playground/SqlitePlayground'),
    status: 'stable'
  },
  {
    id: 'notepad',
    name: 'Online Notepad',
    category: 'Playground',
    route: '/tools/notepad',
    keywords: ['notepad', 'online notepad', 'notes', 'scratchpad', 'text editor', 'autosave', 'quick note'],
    icon: PenLine,
    summary: 'A fast notepad that autosaves to your browser',
    load: () => import('@/islands/playground/Notepad'),
    status: 'beta'
  },
  {
    id: 'todo',
    name: 'Quick To-Do',
    category: 'Playground',
    route: '/tools/todo',
    keywords: ['todo', 'to-do list', 'task list', 'checklist', 'sticky notes', 'quick tasks', 'reminders'],
    icon: StickyNote,
    summary: 'A quick to-do list that saves to your browser',
    load: () => import('@/islands/playground/StickyTodo'),
    status: 'beta'
  },
  {
    id: 'flashcards',
    name: "Flashcard Maker",
    category: 'Playground',
    route: '/tools/flashcards',
    keywords: ["flashcards", "flashcard maker", "flash cards online", "spaced repetition", "study cards", "memorize", "vocabulary cards", "csv flashcards", "kartu belajar", "flashcard", "kartu hafalan", "kartu kosakata", "hafalan", "belajar kosakata", "pengulangan berjarak"],
    icon: Layers,
    summary: "Make flashcard decks and study them with spaced repetition, saved in your browser",
    load: () => import('@/islands/playground/Flashcards'),
    status: 'beta'
  },
  {
    id: 'mind-map',
    name: "Mind Map Maker",
    category: 'Draw',
    route: '/tools/mind-map',
    keywords: ["mind map", "mindmap", "mind map maker", "mind mapping", "brainstorm", "concept map", "idea map", "outline to mind map", "markdown mind map", "peta pikiran", "peta konsep", "buat mind map", "mind map online", "mind mapping online", "membuat peta konsep"],
    icon: GitFork,
    summary: "Make a mind map that arranges itself, by keyboard or touch, and save it as PNG, SVG or an outline",
    load: () => import('@/islands/draw/MindMap'),
    status: 'beta'
  },
  {
    id: 'kanban-board',
    name: "Kanban Board",
    category: 'Playground',
    route: '/tools/kanban-board',
    keywords: ["kanban", "kanban board", "task board", "project board", "personal kanban", "to do doing done", "task manager", "scrum board", "kanban online", "papan kanban", "papan tugas", "manajemen tugas", "kelola proyek", "kanban gratis"],
    icon: KanbanSquare,
    summary: "Task board with columns, labels and due dates, moved by mouse, touch or keyboard and saved in your browser",
    load: () => import('@/islands/playground/KanbanBoard'),
    status: 'beta'
  },
  {
    id: 'whiteboard',
    name: 'Whiteboard',
    category: 'Draw',
    route: '/tools/whiteboard',
    keywords: ['whiteboard', 'draw', 'sketch', 'diagram', 'flowchart', 'mindmap', 'excalidraw', 'canvas'],
    icon: Shapes,
    summary: 'Sketch, diagram, and mind-map on an infinite canvas',
    load: () => import('@/islands/draw/Whiteboard'),
    status: 'stable'
  },
  {
    id: 'db-diagram',
    name: 'DB Diagram',
    category: 'Draw',
    route: '/tools/db-diagram',
    keywords: ['dbml', 'erd', 'er diagram', 'schema', 'database', 'diagram', 'sql', 'tables'],
    icon: Database,
    summary: 'Design database schemas in DBML with a live ER diagram, SQL and image export',
    load: () => import('@/islands/draw/DbDiagram'),
    status: 'beta'
  },
  {
    id: 'signature',
    name: 'Signature Pad',
    category: 'Draw',
    route: '/tools/signature',
    keywords: ['signature', 'sign', 'draw', 'autograph', 'pen', 'png', 'svg'],
    icon: PenLine,
    summary: 'Draw a signature and export it as PNG or SVG',
    load: () => import('@/islands/draw/SignaturePad'),
    status: 'stable'
  }
];

export function getToolById(id: string): ToolDef | undefined {
  return tools.find(tool => tool.id === id);
}

export function getToolByRoute(route: string): ToolDef | undefined {
  return tools.find(tool => tool.route === route);
}

/** Ranked tools with their raw relevance score (highest first). Empty query → all tools, score 0. */
export function searchToolsScored(query: string): { tool: ToolDef; score: number }[] {
  if (!query || query.trim() === '') {
    return tools.map(tool => ({ tool, score: 0 }));
  }
  const lowerQuery = query.toLowerCase().trim();
  return tools
    .map(tool => ({ tool, score: calculateScore(tool, lowerQuery) }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score);
}

export function searchTools(query: string): ToolDef[] {
  if (!query || query.trim() === '') {
    return tools;
  }
  return searchToolsScored(query).map(({ tool }) => tool);
}

/** Split text into lowercase word tokens (letters/digits). */
function tokenize(text: string): string[] {
  return text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
}

/**
 * Crude English stemmer — strips common inflection suffixes so "signed" →
 * "sign", "images" → "image", "converting" → "convert". Only strips when the
 * stem stays at least 3 chars, to avoid mangling short words.
 */
function stem(word: string): string {
  if (word.length <= 3) return word;
  if (word.endsWith('ies') && word.length > 4) return word.slice(0, -3) + 'y';
  for (const suffix of ['ing', 'ed', 'es', 's']) {
    if (word.endsWith(suffix) && word.length - suffix.length >= 3) return word.slice(0, -suffix.length);
  }
  return word;
}

/** Score how well one query token matches a set of field tokens (0 = no match). */
function tokenScore(q: string, qStem: string, fieldTokens: string[], weight: number): number {
  let best = 0;
  for (const t of fieldTokens) {
    if (t === q) return weight; // exact — can't do better
    // Prefix either way ("sig"→"sign", "signed"→"sign") when the shorter side is meaningful.
    if ((t.startsWith(q) || q.startsWith(t)) && Math.min(t.length, q.length) >= 3) {
      best = Math.max(best, weight * 0.85);
      continue;
    }
    if (stem(t) === qStem) best = Math.max(best, weight * 0.7);
  }
  return best;
}

function calculateScore(tool: ToolDef, query: string): number {
  const queryTokens = tokenize(query);
  if (queryTokens.length === 0) return 0;

  const nameTokens = tokenize(tool.name);
  const keywordTokens = tool.keywords.flatMap(tokenize);
  const summaryTokens = tokenize(tool.summary);
  const categoryTokens = tokenize(tool.category);

  // Every query token must match somewhere (AND) so multi-word queries narrow.
  let score = 0;
  for (const q of queryTokens) {
    const qStem = stem(q);
    const best = Math.max(
      tokenScore(q, qStem, nameTokens, 100),
      tokenScore(q, qStem, keywordTokens, 80),
      tokenScore(q, qStem, summaryTokens, 30),
      tokenScore(q, qStem, categoryTokens, 20),
    );
    if (best === 0) return 0;
    score += best;
  }

  // Bonuses that reward tighter matches.
  const q = query.toLowerCase().trim();
  if (tool.name.toLowerCase() === q) score += 200;
  else if (tool.name.toLowerCase().includes(q)) score += 60;
  if (`${tool.name} ${tool.keywords.join(' ')} ${tool.summary}`.toLowerCase().includes(q)) score += 40;

  return score;
}
