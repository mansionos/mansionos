import { useState, useMemo } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Clock,
  GraduationCap,
  Info,
  Laptop,
  Lock,
  Mail,
  Radio,
  Search,
  Shield,
  Terminal,
  Users,
  Sparkles,
  Check,
} from 'lucide-react';

interface TutorialSection {
  id: string;
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  summary: string;
  features: {
    name: string;
    whatItIs: string;
    usedFor: string;
    whyImportant: string;
    whereToFind: string;
    steps: string[];
    practicalExample: string;
  }[];
}

const TUTORIALS: TutorialSection[] = [
  {
    id: 'getting-started',
    title: '1. Getting Started',
    icon: Sparkles,
    summary:
      'Master the macOS-inspired Admin Center interface, window manager, sidebar navigation, top menu bar, and how the escape room control system operates.',
    features: [
      {
        name: 'The macOS Desktop & Dock',
        whatItIs: 'A fully functional desktop environment styled after macOS, featuring an animated Dock at the bottom, translucent menu bar at the top, and draggable application windows.',
        usedFor: 'Launching control applications (Finder, Live Monitor, Mail, Calendar, Settings, Console, Admin Academy), monitoring system status, and switching between active management windows.',
        whyImportant: 'Allows escape room operators to multitask smoothly without closing important panels when managing multiple student teams simultaneously.',
        whereToFind: 'The main screen after entering the Admin Center with your PIN.',
        steps: [
          '1. View the Dock at the bottom of your screen for quick app launchers.',
          '2. Click any app icon in the Dock to open its window.',
          '3. Drag windows by their title bar to reposition them, or use the green traffic light button to maximize.',
          '4. Click the Apple logo in the top-left menu bar to check system status or log out.'
        ],
        practicalExample: 'Opening the Live Monitor in one window while keeping Finder open in another to track online Chromebooks while watching video feeds.',
      },
      {
        name: 'Authentication & PIN Access',
        whatItIs: 'A secure entry gate requiring an administrator PIN code before granting access to the control network.',
        usedFor: 'Preventing unauthorized access to escape room controls and student management tools.',
        whyImportant: 'Ensures students or unauthorized visitors cannot tamper with game states, unlock doors, or alter countdown timers.',
        whereToFind: 'The landing portal when opening the Admin URL.',
        steps: [
          '1. Navigate to the main application URL.',
          '2. Select "Admin Center".',
          '3. Enter your secure 4-digit Administrator PIN.',
          '4. Click Enter to establish your admin session.'
        ],
        practicalExample: 'Entering the master PIN during pre-event setup to log into the control dashboard on the lead instructor laptop.',
      },
    ],
  },
  {
    id: 'chromebook-setup',
    title: '2. Setting Up MansionOS Chromebooks',
    icon: Laptop,
    summary:
      'Prepare student Chromebooks, launch MansionOS, enter the connection code and PIN, assign station names, and organize physical stations.',
    features: [
      {
        name: 'MansionOS Device Enrollment',
        whatItIs: 'The student-facing operating system interface designed specifically for classroom Chromebooks running escape room challenges.',
        usedFor: 'Presenting immersive clues, emails, security logs, and diary entries to students while linking their device telemetry back to the Admin Center.',
        whyImportant: 'Provides students with a dedicated, mysterious atmosphere while enabling real-time remote monitoring and messaging from the instructors.',
        whereToFind: 'At the root URL by selecting "MansionOS".',
        steps: [
          '1. Open Chrome on the student laptop and go to the app URL.',
          '2. Select "MansionOS" on the landing screen.',
          '3. Enter the Collector Network connection code and Mansion PIN provided by the Admin Center.',
          '4. Assign a unique station identifier (e.g., "Gallery Laptop 1").'
        ],
        practicalExample: 'Enrolling 6 student Chromebooks 15 minutes before the escape room experience begins so they are ready for the introductory briefing.',
      },
      {
        name: 'Physical Station Setup Guide',
        whatItIs: 'A structured spatial layout plan organizing student Chromebooks into physical puzzle zones (Gallery Team, Study Team, Final Challenge).',
        usedFor: 'Guiding instructors on where to physically position each laptop and which physical puzzle props correspond to each station.',
        whyImportant: 'Ensures smooth student movement and prevents bottlenecks around specific clues.',
        whereToFind: 'Admin Center -> Finder -> Station Layout & Physical Guide.',
        steps: [
          '1. Place Gallery Team Chromebook on Table A near the portrait gallery props.',
          '2. Place Study Team Chromebook on Table B near the archive binders.',
          '3. Place Final Challenge Chromebook at the center desk for the final escape protocol.',
          '4. Verify each laptop shows "Online" in the Admin Center Finder.'
        ],
        practicalExample: 'Setting up Table A with portrait frames and magnifying glasses right next to the Gallery Chromebook.',
      },
    ],
  },
  {
    id: 'chromebook-management',
    title: '3. Chromebook Management',
    icon: Users,
    summary:
      'Manage connected student devices via the Device Manager, check online status, view live screen mirrors, and operate individual control windows.',
    features: [
      {
        name: 'Individual Chromebook Control Windows',
        whatItIs: 'A macOS-style resizable window dedicated to managing a single student Chromebook with live screen preview and remote control.',
        usedFor: 'Viewing what students see on their screen, locking devices when time expires, taking over input, and triggering remote commands.',
        whyImportant: 'Gives instructors precise oversight of student progress without needing to constantly walk around the room.',
        whereToFind: 'Admin Center -> Finder -> Click any connected Chromebook device row.',
        steps: [
          '1. Open the Finder app in the Admin Center dock.',
          '2. Locate the student Chromebook in the device list.',
          '3. Click on the device name to open its dedicated floating control window.',
          '4. Toggle "Interactive Mirror & Takeover" to remotely assist students or lock their screen.'
        ],
        practicalExample: 'Opening the control window for "Study Laptop 2" to verify whether the students discovered the hidden diary password.',
      },
      {
        name: 'Device Lock & Input Takeover',
        whatItIs: 'A remote command toggle that instantly locks a student screen or enables direct mouse/keyboard takeover from the admin dashboard.',
        usedFor: 'Pausing the game during a safety announcement or taking control to reset a stuck puzzle window.',
        whyImportant: 'Maintains order and helps students who are severely stuck on a technical glitch.',
        whereToFind: 'Inside any individual Chromebook Control Window toolbar.',
        steps: [
          '1. Open the target Chromebook control window.',
          '2. Click "Lock Device Screen" to freeze student input and display a paused notice.',
          '3. Click "Enable Remote Takeover" to control their mouse pointer directly.',
          '4. Click unlock to return control back to the students.'
        ],
        practicalExample: 'Locking all screens temporarily to gather student attention for a mandatory mid-game hint announcement.',
      },
    ],
  },
  {
    id: 'mansion-apps',
    title: '4. Understanding MansionOS Applications',
    icon: BookOpen,
    summary:
      'Explore the built-in MansionOS applications (File Explorer, Mansion Mail, Security Center, Records Archive, Collector\'s Diary, System Logs) and their puzzle roles.',
    features: [
      {
        name: 'MansionOS Built-In Apps Overview',
        whatItIs: 'The core software suite pre-installed on every MansionOS Chromebook simulating a Victorian estate computer system.',
        usedFor: 'Providing students with clues, archives, emails, and system logs needed to solve the escape room mysteries.',
        whyImportant: 'Forms the narrative core of the escape room experience.',
        whereToFind: 'Available on the Windows-inspired MansionOS desktop and Start Menu.',
        steps: [
          '1. File Explorer: Browse estate folders for hidden clues.',
          '2. Mansion Mail: Read incoming letters and encrypted messages.',
          '3. Security Center: Review security logs and camera timestamps.',
          '4. Records Archive & Collector\'s Diary: Piece together the Blackwood family history.'
        ],
        practicalExample: 'Students opening Mansion Mail to read a warning letter from Clara Blackwood about the estate safe combination.',
      },
    ],
  },
  {
    id: 'multi-admin',
    title: '5. Multi-Admin Management',
    icon: Shield,
    summary:
      'Manage multiple administrators, assign roles (Owner, Administrator, Assistant), issue invite PINs, and audit active admin sessions.',
    features: [
      {
        name: 'Admin Team & Role Tiers',
        whatItIs: 'A hierarchical access control system allowing multiple instructors to collaborate on the same Admin Center instance.',
        usedFor: 'Delegating monitoring tasks among staff members while restricting sensitive master settings to the lead instructor (Owner).',
        whyImportant: 'Essential for large escape room events with multiple game masters overseeing different rooms.',
        whereToFind: 'Admin Center -> Admin Team app in the Dock.',
        steps: [
          '1. Open the Admin Team app from the dock.',
          '2. Click "Register New Admin".',
          '3. Assign a name, role (Owner, Administrator, Assistant), and PIN.',
          '4. Review online status and revoke access instantly if needed.'
        ],
        practicalExample: 'Creating an "Assistant" account for a volunteer game master so they can send hint emails without altering security PINs.',
      },
    ],
  },
  {
    id: 'mansion-mail',
    title: '6. Mansion Mail',
    icon: Mail,
    summary:
      'Compose, schedule, and broadcast mysterious emails and alerts to individual student Chromebooks, groups, or all laptops simultaneously.',
    features: [
      {
        name: 'Email Dispatch & Scheduling',
        whatItIs: 'A messaging engine allowing administrators to send in-character emails or urgent notifications directly to student Mansion Mail inboxes.',
        usedFor: 'Injecting dynamic story twists, delivering timed hints, or warning students of approaching security lockdowns.',
        whyImportant: 'Keeps the narrative pacing dynamic and responsive to student actions.',
        whereToFind: 'Admin Center -> Mail app or top Quick Actions bar.',
        steps: [
          '1. Click the Mail app icon or New Message button.',
          '2. Choose a sender preset (e.g., Clara Blackwood, Estate Solicitor) or custom name.',
          '3. Select target scope (All Devices, Specific Group, or Single Chromebook).',
          '4. Type your subject and message body, then click Send or Schedule.'
        ],
        practicalExample: 'Sending an automated hint email 15 minutes into the game if the Study Team has not yet opened the Records Archive.',
      },
    ],
  },
  {
    id: 'story-events',
    title: '7. Story & Event Control',
    icon: Radio,
    summary:
      'Trigger live story events, security alerts, emergency sirens, and dramatic audio-visual cues across all connected Chromebooks in real time.',
    features: [
      {
        name: 'Live Story Broadcast Controls',
        whatItIs: 'An emergency and narrative broadcast console for triggering immersive sound effects, screen flashing, and alert banners.',
        usedFor: 'Signaling dramatic plot developments like power outages, approaching thunderstorms, or time running out.',
        whyImportant: 'Elevates the immersion and creates unforgettable theatrical moments for students.',
        whereToFind: 'Admin Center -> Finder top panel / Quick Broadcast toolbar.',
        steps: [
          '1. Select the target scope (All devices or specific team).',
          '2. Click "Trigger Story Event" or "Security Alert".',
          '3. Choose the alert severity (Info, Warning, Critical).',
          '4. Watch student screens instantly receive the immersive broadcast banner.'
        ],
        practicalExample: 'Triggering a "Security Breach" alert with red flashing borders when the final countdown enters its last 5 minutes.',
      },
    ],
  },
  {
    id: 'challenge-monitoring',
    title: '8. Challenge Monitoring',
    icon: Clock,
    summary:
      'Monitor student progress, track online/offline status, view live telemetry, and measure completion times across all teams.',
    features: [
      {
        name: 'Real-Time Telemetry & Status Tracker',
        whatItIs: 'A live dashboard displaying active connections, network latency, battery levels, and current app usage for every student Chromebook.',
        usedFor: 'Spotting technical issues, disconnections, or struggling teams before they get frustrated.',
        whyImportant: 'Ensures the escape room runs without technical hiccups.',
        whereToFind: 'Admin Center -> Finder dashboard overview & Device Cards.',
        steps: [
          '1. Open the Finder app to view the connection health grid.',
          '2. Check the green/red status indicator next to each device name.',
          '3. Inspect live latency (RTT) and battery indicators.',
          '4. Click any device to open its live mirror view.'
        ],
        practicalExample: 'Noticing that Gallery Laptop 1 has low battery and dispatching a game master with a power bank.',
      },
    ],
  },
  {
    id: 'security-center',
    title: '9. Security Center & Final PIN',
    icon: Lock,
    summary:
      'Configure master PINs, manage security override codes, and oversee final escape protocol verification.',
    features: [
      {
        name: 'Master PIN & Security Configuration',
        whatItIs: 'Control settings for updating admin access PINs, Mansion connection codes, and security override passcodes.',
        usedFor: 'Securing the backend between events and resetting puzzles for the next student group.',
        whyImportant: 'Prevents cheating and allows quick resets between school groups.',
        whereToFind: 'Admin Center -> Settings app -> Security & PINs tab.',
        steps: [
          '1. Open System Settings in the Mac Dock.',
          '2. Select the "Security & PINs" tab.',
          '3. Update the Admin Master PIN or Mansion Connection PIN as needed.',
          '4. Click Save Changes to synchronize instantly across all servers.'
        ],
        practicalExample: 'Rotating the connection PIN between morning and afternoon school groups for maximum security.',
      },
    ],
  },
  {
    id: 'network-manager',
    title: '10. Network Manager, Activity Logs & Settings',
    icon: Terminal,
    summary:
      'Audit system logs, inspect network packets, manage WebSocket connections, and configure default connection rooms.',
    features: [
      {
        name: 'Console & Network Audit Log',
        whatItIs: 'A real-time logging terminal recording every network connection, message dispatch, error, and security event.',
        usedFor: 'Debugging connectivity issues, verifying message delivery timestamps, and auditing administrator actions.',
        whyImportant: 'Provides diagnostic transparency for troubleshooting during live events.',
        whereToFind: 'Admin Center -> Console app in the Dock.',
        steps: [
          '1. Click the Console icon in the Mac Dock.',
          '2. Filter logs by severity (Info, Warning, Error).',
          '3. Review live WebSocket handshake statuses and packet transmission logs.',
          '4. Copy logs for technical support if any anomaly occurs.'
        ],
        practicalExample: 'Checking the console log to verify whether a student laptop successfully received the broadcasted clue email.',
      },
    ],
  },
];

export function AdminAcademyWindow() {
  const [selectedSectionId, setSelectedSectionId] = useState<string>('getting-started');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [completedTutorials, setCompletedTutorials] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem('mansion_admin_academy_completed');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const toggleCompleted = (id: string) => {
    const updated = { ...completedTutorials, [id]: !completedTutorials[id] };
    setCompletedTutorials(updated);
    try {
      localStorage.setItem('mansion_admin_academy_completed', JSON.stringify(updated));
    } catch {}
  };

  const filteredTutorials = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return TUTORIALS;
    return TUTORIALS.filter(
      (sec) =>
        sec.title.toLowerCase().includes(q) ||
        sec.summary.toLowerCase().includes(q) ||
        sec.features.some(
          (f) =>
            f.name.toLowerCase().includes(q) ||
            f.whatItIs.toLowerCase().includes(q) ||
            f.practicalExample.toLowerCase().includes(q)
        )
    );
  }, [searchQuery]);

  const activeSection =
    TUTORIALS.find((s) => s.id === selectedSectionId) ?? TUTORIALS[0];

  const completedCount = Object.values(completedTutorials).filter(Boolean).length;
  const progressPercent = Math.round((completedCount / TUTORIALS.length) * 100);

  return (
    <div className="h-full flex flex-col sm:flex-row bg-[#1e1f26] text-zinc-100 select-none overflow-hidden font-sans">
      {/* Sidebar Navigation */}
      <aside className="w-full sm:w-72 shrink-0 border-b sm:border-b-0 sm:border-r border-white/10 bg-[#16171d]/90 flex flex-col">
        {/* Header & Search */}
        <div className="p-4 border-b border-white/10 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-orange-500 to-amber-600 flex items-center justify-center shadow-md">
                <GraduationCap className="w-4 h-4 text-white" />
              </div>
              <div>
                <h2 className="text-xs font-bold text-zinc-100 uppercase tracking-wider">
                  Admin Academy
                </h2>
                <p className="text-[10px] text-zinc-400">Escape Room Training Guide</p>
              </div>
            </div>
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-orange-500/20 text-orange-300 border border-orange-500/30 tabular-nums">
              {progressPercent}% Done
            </span>
          </div>

          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 w-3.5 h-3.5 text-zinc-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tutorials & features..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-zinc-900 border border-white/10 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-orange-500"
            />
          </div>
        </div>

        {/* Tutorial List */}
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {filteredTutorials.map((sec) => {
            const IconComponent = sec.icon;
            const isSelected = sec.id === selectedSectionId;
            const isDone = completedTutorials[sec.id];
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => setSelectedSectionId(sec.id)}
                className={`w-full flex items-center justify-between p-2.5 rounded-xl text-left transition-all ${
                  isSelected
                    ? 'bg-orange-500/20 border border-orange-500/30 text-white font-medium shadow-sm'
                    : 'text-zinc-300 hover:bg-white/5 border border-transparent'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                      isSelected
                        ? 'bg-orange-500 text-white'
                        : 'bg-zinc-800 text-zinc-400'
                    }`}
                  >
                    <IconComponent className="w-3.5 h-3.5" />
                  </div>
                  <span className="text-xs truncate">{sec.title}</span>
                </div>
                {isDone && (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 ml-1" />
                )}
              </button>
            );
          })}
        </div>

        {/* Physical Quick Guide Callout */}
        <div className="p-3 border-t border-white/10 bg-zinc-900/50">
          <div className="text-[11px] font-semibold text-zinc-300 flex items-center gap-1.5">
            <Info className="w-3.5 h-3.5 text-amber-400" />
            <span>Station Setup Note</span>
          </div>
          <p className="mt-1 text-[10px] text-zinc-400 leading-relaxed">
            Gallery Team (Table A), Study Team (Table B), Final Challenge (Center). Ensure all devices show green online indicators before student arrival.
          </p>
        </div>
      </aside>

      {/* Main Content Viewer */}
      <main className="flex-1 min-w-0 p-6 sm:p-8 overflow-y-auto space-y-6">
        {/* Section Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-white/10">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-md bg-orange-500/20 text-orange-300 border border-orange-500/30">
                Official Guide
              </span>
              <span className="text-xs text-zinc-400">Mansion Admin Academy</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
              {activeSection.title}
            </h1>
            <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed max-w-2xl">
              {activeSection.summary}
            </p>
          </div>

          <button
            type="button"
            onClick={() => toggleCompleted(activeSection.id)}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all shadow-sm ${
              completedTutorials[activeSection.id]
                ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-white/10'
            }`}
          >
            <Check className="w-4 h-4" />
            <span>
              {completedTutorials[activeSection.id]
                ? 'Tutorial Completed'
                : 'Mark as Complete'}
            </span>
          </button>
        </div>

        {/* Feature Cards Breakdown */}
        <div className="space-y-6">
          {activeSection.features.map((feat, idx) => (
            <div
              key={idx}
              className="rounded-2xl border border-white/10 bg-[#16171d]/80 p-5 sm:p-6 space-y-4 shadow-lg backdrop-blur"
            >
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-base font-bold text-orange-400 flex items-center gap-2">
                  <span className="w-6 h-6 rounded-lg bg-orange-500/20 text-orange-300 border border-orange-500/30 flex items-center justify-center text-xs">
                    {idx + 1}
                  </span>
                  <span>{feat.name}</span>
                </h3>
                <span className="text-[11px] font-mono px-2.5 py-1 rounded-lg bg-zinc-900 border border-white/10 text-zinc-300">
                  📍 {feat.whereToFind}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                <div className="p-3.5 rounded-xl bg-zinc-900/60 border border-white/5 space-y-1">
                  <div className="font-semibold text-zinc-300 uppercase tracking-wider text-[10px]">
                    1. What it is
                  </div>
                  <div className="text-zinc-400 leading-relaxed">{feat.whatItIs}</div>
                </div>
                <div className="p-3.5 rounded-xl bg-zinc-900/60 border border-white/5 space-y-1">
                  <div className="font-semibold text-zinc-300 uppercase tracking-wider text-[10px]">
                    2. What it is used for
                  </div>
                  <div className="text-zinc-400 leading-relaxed">{feat.usedFor}</div>
                </div>
                <div className="p-3.5 rounded-xl bg-zinc-900/60 border border-white/5 space-y-1">
                  <div className="font-semibold text-zinc-300 uppercase tracking-wider text-[10px]">
                    3. Why it is important
                  </div>
                  <div className="text-zinc-400 leading-relaxed">
                    {feat.whyImportant}
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-orange-500/10 border border-orange-500/20 space-y-2">
                <div className="text-xs font-semibold text-orange-300 uppercase tracking-wider">
                  5. Step-by-Step Instructions
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-zinc-200">
                  {feat.steps.map((step, sIdx) => (
                    <div key={sIdx} className="flex items-start gap-2 bg-zinc-950/40 p-2.5 rounded-lg border border-white/5">
                      <span className="text-orange-400 font-bold shrink-0">·</span>
                      <span className="leading-relaxed">{step}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-start gap-3 text-xs">
                <Sparkles className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-emerald-300">
                    6. Practical Event Example:{' '}
                  </span>
                  <span className="text-emerald-100/90 leading-relaxed">
                    {feat.practicalExample}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Footer Navigation */}
        <div className="pt-6 border-t border-white/10 flex items-center justify-between">
          <button
            type="button"
            onClick={() => {
              const idx = TUTORIALS.findIndex((s) => s.id === selectedSectionId);
              if (idx > 0) setSelectedSectionId(TUTORIALS[idx - 1].id);
            }}
            disabled={TUTORIALS.findIndex((s) => s.id === selectedSectionId) === 0}
            className="px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 text-xs font-medium text-zinc-200 border border-white/10"
          >
            ← Previous Tutorial
          </button>
          <button
            type="button"
            onClick={() => {
              const idx = TUTORIALS.findIndex((s) => s.id === selectedSectionId);
              if (idx < TUTORIALS.length - 1)
                setSelectedSectionId(TUTORIALS[idx + 1].id);
            }}
            disabled={
              TUTORIALS.findIndex((s) => s.id === selectedSectionId) ===
              TUTORIALS.length - 1
            }
            className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:opacity-40 text-xs font-semibold text-white flex items-center gap-1.5 shadow-sm"
          >
            <span>Next Tutorial</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </main>
    </div>
  );
}
