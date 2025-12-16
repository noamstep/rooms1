import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { initializeApp } from 'firebase/app';
import { 
  getAuth, 
  signInAnonymously, 
  onAuthStateChanged,
  signInWithCustomToken
} from 'firebase/auth';
import { 
  getFirestore, 
  collection, 
  addDoc, 
  setDoc,
  getDoc,
  updateDoc,
  arrayUnion,
  onSnapshot, 
  deleteDoc, 
  doc, 
  query,
  writeBatch,
  where,
  getDocs
} from 'firebase/firestore';
import { 
  Clock, 
  Users, 
  Trash2, 
  CheckCircle, 
  XCircle, 
  ChevronLeft, 
  ChevronRight,
  User,
  LayoutGrid,
  Maximize,
  Presentation,
  CalendarDays,
  CalendarRange,
  Repeat,
  Shield,
  LogOut,
  Settings,
  StickyNote,
  Mail,
  UserPlus,
  Lock,
  Key,
  Check,
  AlertTriangle,
  CalendarX,
  CalendarOff,
  Calendar
} from 'lucide-react';

// --- Firebase Configuration ---
// הערה: כשתעלה את האתר לאוויר (Production), החלף את השורה הבאה בהגדרות ה-Firebase האמיתיות שלך
// const firebaseConfig = { apiKey: "...", authDomain: "...", ... };
const firebaseConfig = {
  apiKey: "AIzaSyB_6DBtCNTE1WVaP6-DCj_cGaGEYENY0s8",
  authDomain: "rooms-hof-hacarmel.firebaseapp.com",
  projectId: "rooms-hof-hacarmel",
  storageBucket: "rooms-hof-hacarmel.firebasestorage.app",
  messagingSenderId: "1057758276088",
  appId: "1:1057758276088:web:182a94c7362205b5294e0d"
};


const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
// משתמשים במזהה האפליקציה של הסביבה הנוכחית, או בברירת מחדל אם מעלים לשרת חיצוני
const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id';

// --- Constants ---
const ROOMS = [
  { id: 'regular-1', name: 'חדר 1', type: 'regular', icon: LayoutGrid, color: 'bg-blue-100 text-blue-800' },
  { id: 'regular-2', name: 'חדר 2', type: 'regular', icon: LayoutGrid, color: 'bg-blue-100 text-blue-800' },
  { id: 'regular-3', name: 'חדר 3', type: 'regular', icon: LayoutGrid, color: 'bg-blue-100 text-blue-800' },
  { id: 'regular-4', name: 'חדר 4', type: 'regular', icon: LayoutGrid, color: 'bg-blue-100 text-blue-800' },
  { id: 'regular-5', name: 'חדר 5', type: 'regular', icon: LayoutGrid, color: 'bg-blue-100 text-blue-800' },
  { id: 'large-1',   name: 'חדר טיפול גדול', type: 'large', icon: Maximize, color: 'bg-purple-100 text-purple-800' },
  { id: 'meeting-1', name: 'חדר ישיבות', type: 'meeting', icon: Presentation, color: 'bg-orange-100 text-orange-800' },
];

const GRID_HOURS = Array.from({ length: 13 }, (_, i) => i + 8); 

// --- Helper Functions ---

const timeStringToFloat = (timeStr) => {
  if (!timeStr) return 0;
  const [hours, minutes] = timeStr.split(':').map(Number);
  return hours + (minutes / 60);
};

const floatToTimeString = (floatVal) => {
  const hours = Math.floor(floatVal);
  const minutes = Math.round((floatVal - hours) * 60);
  return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
};

const formatDate = (date) => {
  const d = new Date(date);
  let month = '' + (d.getMonth() + 1);
  let day = '' + d.getDate();
  const year = d.getFullYear();
  if (month.length < 2) month = '0' + month;
  if (day.length < 2) day = '0' + day;
  return [year, month, day].join('-');
};

const formatDisplayDate = (dateStr) => {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  return `${getDayName(date.getDay())}, ${date.getDate()}/${date.getMonth() + 1}`;
};

const getDayName = (dayIndex) => {
  const days = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
  return days[dayIndex];
};

const getFullDayName = (dateStr) => {
  const days = ['יום ראשון', 'יום שני', 'יום שלישי', 'יום רביעי', 'יום חמישי', 'יום שישי', 'יום שבת'];
  return days[new Date(dateStr).getDay()];
};

// --- Components ---

export default function PsychRoomManager() {
  // User State
  const [user, setUser] = useState(null);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  
  // Admin State
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminPasswordInput, setAdminPasswordInput] = useState('');
  const [showAdminLogin, setShowAdminLogin] = useState(false);
  const [adminLoginError, setAdminLoginError] = useState('');
  const [storedAdminPassword, setStoredAdminPassword] = useState('admin123');
  
  // View State
  const [viewMode, setViewMode] = useState('day');
  const [selectedDate, setSelectedDate] = useState(formatDate(new Date()));
  const [selectedRoomForWeek, setSelectedRoomForWeek] = useState(ROOMS[0].id);
  
  // Data State
  const [bookings, setBookings] = useState([]);
  const [allowedEmails, setAllowedEmails] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loginError, setLoginError] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);
  
  // Drag Selection State
  const [dragSelection, setDragSelection] = useState(null); 

  // Modal State
  const [bookingModal, setBookingModal] = useState({ 
    open: false, 
    roomId: null, 
    date: null,
    startTimeStr: '08:00', 
    endTimeStr: '09:00' 
  });
  const [isRecurring, setIsRecurring] = useState(false);
  const [recurringEndDate, setRecurringEndDate] = useState(''); 
  const [noteInput, setNoteInput] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Confirmation/Conflict Modals
  const [confirmModal, setConfirmModal] = useState({ open: false, title: '', message: '', onConfirm: null });
  const [recurringDeleteModal, setRecurringDeleteModal] = useState({ open: false, bookingId: null, dateStr: null });
  const [conflictModal, setConflictModal] = useState({ open: false, conflicts: [], pendingBooking: null });

  // Admin Management State
  const [showUserManage, setShowUserManage] = useState(false);
  const [manageTab, setManageTab] = useState('emails'); 
  const [newEmailInput, setNewEmailInput] = useState('');
  const [newAdminPassword, setNewAdminPassword] = useState('');
  const [settingsMsg, setSettingsMsg] = useState({ text: '', type: '' });
  const [usersList, setUsersList] = useState([]);

  // --- Auth & Data Loading ---
  useEffect(() => {
    const initAuth = async () => {
      // Use custom token if available (in preview environment)
      if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
        await signInWithCustomToken(auth, __initial_auth_token);
      } else {
        await signInAnonymously(auth);
      }
    };
    initAuth();

    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        const savedName = localStorage.getItem('psych_app_username');
        const savedEmail = localStorage.getItem('psych_app_email');
        if (savedName && savedEmail) {
          setDisplayName(savedName);
          setEmail(savedEmail);
          setIsLoggedIn(true);
        }
      }
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!user) return;
    const fetchSettings = async () => {
       try {
         // Using 'artifacts' path structure compatible with both environments if configured
         const docRef = doc(db, 'artifacts', appId, 'public', 'data', 'app_settings', 'admin');
         const snapshot = await getDoc(docRef);
         if (snapshot.exists() && snapshot.data().password) {
           setStoredAdminPassword(snapshot.data().password);
         }
       } catch (err) {
         console.error("Error fetching admin settings", err);
       }
    };
    fetchSettings();
  }, [user]);

  useEffect(() => {
    if (!user) return;
    const q = query(collection(db, 'artifacts', appId, 'public', 'data', 'room_bookings'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const loadedBookings = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setBookings(loadedBookings);
      setLoading(false);
      const uniqueUsers = Array.from(new Set(loadedBookings.map(b => b.userName))).sort();
      setUsersList(uniqueUsers);
    });
    return () => unsubscribe();
  }, [user]);

  useEffect(() => {
    if (!user) return;
    const q = query(collection(db, 'artifacts', appId, 'public', 'data', 'allowed_emails'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const emails = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setAllowedEmails(emails);
    });
    return () => unsubscribe();
  }, [user]);

  // --- Logic Helpers ---

  const isSlotTaken = (roomId, start, end, dateStr) => {
    const dayOfWeek = new Date(dateStr).getDay();
    
    return bookings.some(b => {
      if (b.roomId !== roomId) return false;
      
      // Time check
      if (!((start < b.endHour) && (end > b.startHour))) return false;

      if (b.isRecurring) {
        if (b.dayOfWeek !== dayOfWeek) return false;
        if (b.date > dateStr) return false; 
        if (b.recurringEndDate && b.recurringEndDate < dateStr) return false; 
        if (b.exceptions && b.exceptions.includes(dateStr)) return false; 
        return true;
      } else {
        return b.date === dateStr;
      }
    });
  };

  const findCollisionsForRecurring = (roomId, start, end, startDayOfWeek, startDate, endDate) => {
    const collisions = [];
    const limitDate = endDate ? new Date(endDate) : new Date(new Date(startDate).setFullYear(new Date(startDate).getFullYear() + 1));
    const currentDate = new Date(startDate);

    let iterations = 0;
    
    while (currentDate <= limitDate && iterations < 365) {
      const dateStr = formatDate(currentDate);
      if (isSlotTaken(roomId, start, end, dateStr)) {
        collisions.push(dateStr);
      }
      currentDate.setDate(currentDate.getDate() + 7);
      iterations++;
    }
    return collisions;
  };

  const handleDateChange = (days) => {
    const current = new Date(selectedDate);
    current.setDate(current.getDate() + days);
    setSelectedDate(formatDate(current));
  };

  const jumpToToday = () => {
    setSelectedDate(formatDate(new Date()));
  };

  const getWeekDates = (centerDateStr) => {
    const current = new Date(centerDateStr);
    const day = current.getDay();
    const diff = current.getDate() - day;
    const sunday = new Date(current.setDate(diff));
    
    const week = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(sunday);
      d.setDate(sunday.getDate() + i);
      week.push(formatDate(d));
    }
    return week;
  };

  // --- Mouse / Drag Actions ---

  const finishDrag = useCallback(() => {
    if (!dragSelection) return;

    const minH = Math.min(dragSelection.startHour, dragSelection.currentHour);
    const maxH = Math.max(dragSelection.startHour, dragSelection.currentHour);
    
    const startTimeStr = floatToTimeString(minH);
    const endTimeStr = floatToTimeString(maxH + 0.5);

    setBookingModal({ 
      open: true, 
      roomId: dragSelection.roomId, 
      date: dragSelection.date, 
      startTimeStr, 
      endTimeStr 
    });
    
    setDragSelection(null);
    setIsRecurring(false);
    setRecurringEndDate('');
    setNoteInput('');
    setErrorMsg('');
  }, [dragSelection]);

  useEffect(() => {
    const handleGlobalMouseUp = () => {
      if (dragSelection) {
        finishDrag();
      }
    };
    window.addEventListener('mouseup', handleGlobalMouseUp);
    return () => window.removeEventListener('mouseup', handleGlobalMouseUp);
  }, [dragSelection, finishDrag]);

  const handleMouseDown = (roomId, date, hour) => {
    setDragSelection({
      roomId,
      date,
      startHour: hour,
      currentHour: hour
    });
  };

  const handleMouseEnter = (roomId, date, hour) => {
    if (!dragSelection) return;
    if (dragSelection.roomId !== roomId || dragSelection.date !== date) return;
    
    setDragSelection(prev => ({ ...prev, currentHour: hour }));
  };

  // --- Actions ---

  const handleUserLogin = async (e) => {
    e.preventDefault();
    setLoginError('');
    setLoginLoading(true);

    const emailToAuth = email.trim().toLowerCase();
    
    try {
      const emailDocRef = doc(db, 'artifacts', appId, 'public', 'data', 'allowed_emails', emailToAuth);
      const emailDoc = await getDoc(emailDocRef);

      if (emailDoc.exists()) {
        localStorage.setItem('psych_app_username', displayName);
        localStorage.setItem('psych_app_email', emailToAuth);
        setIsLoggedIn(true);
      } else {
        setLoginError('כתובת המייל אינה מורשית. אנא פנה למנהלת המערכת.');
      }
    } catch (err) {
      console.error(err);
      setLoginError('שגיאה בהתחברות. נסה שוב.');
    } finally {
      setLoginLoading(false);
    }
  };

  const handleAdminLogin = (e) => {
    e.preventDefault();
    setAdminLoginError('');
    if (adminPasswordInput === storedAdminPassword) {
      setIsAdmin(true);
      setShowAdminLogin(false);
      setAdminPasswordInput('');
      
      if (!isLoggedIn) {
        setDisplayName('מנהלת המערכת');
        setEmail('admin@system');
        setIsLoggedIn(true);
      }
    } else {
      setAdminLoginError('סיסמה שגויה');
    }
  };

  const handleChangeAdminPassword = async () => {
    setSettingsMsg({ text: '', type: '' });
    if (newAdminPassword.length < 4) {
      setSettingsMsg({ text: 'הסיסמה חייבת להכיל לפחות 4 תווים', type: 'error' });
      return;
    }
    try {
      await setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'app_settings', 'admin'), {
        password: newAdminPassword
      });
      setStoredAdminPassword(newAdminPassword);
      setNewAdminPassword('');
      setSettingsMsg({ text: 'הסיסמה שונתה בהצלחה', type: 'success' });
      
      setTimeout(() => setSettingsMsg({ text: '', type: '' }), 3000);
    } catch (err) {
      console.error(err);
      setSettingsMsg({ text: 'שגיאה בשמירת הסיסמה', type: 'error' });
    }
  };

  const handleAddEmail = async () => {
    if (!newEmailInput.includes('@')) return;
    const emailToAdd = newEmailInput.trim().toLowerCase();
    try {
      await setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'allowed_emails', emailToAdd), {
        email: emailToAdd,
        createdAt: new Date().toISOString()
      });
      setNewEmailInput('');
    } catch (err) {
      console.error(err);
      alert('שגיאה בהוספת מייל');
    }
  };

  const handleDeleteEmail = async (emailId) => {
    setConfirmModal({
      open: true,
      title: 'מחיקת הרשאה',
      message: 'האם למחוק כתובת זו? המשתמש לא יוכל להתחבר יותר.',
      onConfirm: async () => {
        try {
          await deleteDoc(doc(db, 'artifacts', appId, 'public', 'data', 'allowed_emails', emailId));
          setConfirmModal({ open: false, title: '', message: '', onConfirm: null });
        } catch (err) {
          console.error(err);
        }
      }
    });
  };

  const initiateBooking = async () => {
    if (!bookingModal.roomId || !bookingModal.startTimeStr || !bookingModal.endTimeStr) return;
    
    const targetDate = bookingModal.date || selectedDate;

    const startVal = timeStringToFloat(bookingModal.startTimeStr);
    const endVal = timeStringToFloat(bookingModal.endTimeStr);

    if (startVal >= endVal) {
      setErrorMsg('שעת הסיום חייבת להיות מאוחרת משעת ההתחלה');
      return;
    }

    setLoading(true);
    
    const bookingData = {
      roomId: bookingModal.roomId,
      roomName: ROOMS.find(r => r.id === bookingModal.roomId).name,
      startHour: startVal,
      endHour: endVal,
      date: targetDate, 
      dayOfWeek: new Date(targetDate).getDay(),
      userId: user.uid,
      userName: displayName, 
      userEmail: email,
      isRecurring: isRecurring,
      recurringEndDate: isRecurring ? recurringEndDate : null,
      note: noteInput,
      createdAt: new Date().toISOString(),
      exceptions: [] 
    };

    if (isRecurring) {
      const conflicts = findCollisionsForRecurring(
        bookingModal.roomId, 
        startVal, 
        endVal, 
        bookingData.dayOfWeek, 
        targetDate, 
        recurringEndDate
      );

      if (conflicts.length > 0) {
        setLoading(false);
        setConflictModal({ open: true, conflicts, pendingBooking: bookingData });
        return;
      }
    } else {
      if (isSlotTaken(bookingModal.roomId, startVal, endVal, targetDate)) {
        setErrorMsg('החדר תפוס בשעות שנבחרו.');
        setLoading(false);
        return;
      }
    }

    saveBooking(bookingData);
  };

  const saveBooking = async (data) => {
    try {
      await addDoc(collection(db, 'artifacts', appId, 'public', 'data', 'room_bookings'), data);
      setBookingModal({ ...bookingModal, open: false });
      setConflictModal({ open: false, conflicts: [], pendingBooking: null });
    } catch (err) {
      console.error(err);
      setErrorMsg('שגיאה בשמירת ההזמנה');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmWithConflicts = () => {
    if (!conflictModal.pendingBooking) return;
    const finalBooking = {
      ...conflictModal.pendingBooking,
      exceptions: conflictModal.conflicts
    };
    setLoading(true);
    saveBooking(finalBooking);
  };

  const handleDeleteBookingClick = (bookingId, dateStr, e) => {
    e.stopPropagation();
    const booking = bookings.find(b => b.id === bookingId);
    if (!booking) return;

    if (booking.isRecurring) {
      setRecurringDeleteModal({ open: true, bookingId, dateStr });
    } else {
      setConfirmModal({
        open: true,
        title: 'ביטול הזמנה',
        message: 'האם את/ה בטוח/ה שברצונך לבטל את ההזמנה?',
        onConfirm: async () => {
          try {
            await deleteDoc(doc(db, 'artifacts', appId, 'public', 'data', 'room_bookings', bookingId));
            setConfirmModal({ open: false, title: '', message: '', onConfirm: null });
          } catch (err) {
            console.error("Error deleting:", err);
          }
        }
      });
    }
  };

  const handleDeleteSeries = async () => {
    if (!recurringDeleteModal.bookingId) return;
    try {
      await deleteDoc(doc(db, 'artifacts', appId, 'public', 'data', 'room_bookings', recurringDeleteModal.bookingId));
      setRecurringDeleteModal({ open: false, bookingId: null, dateStr: null });
    } catch (err) {
      console.error("Error deleting series:", err);
    }
  };

  const handleDeleteSpecificInstance = async () => {
    if (!recurringDeleteModal.bookingId || !recurringDeleteModal.dateStr) return;
    try {
      const bookingRef = doc(db, 'artifacts', appId, 'public', 'data', 'room_bookings', recurringDeleteModal.bookingId);
      await updateDoc(bookingRef, {
        exceptions: arrayUnion(recurringDeleteModal.dateStr)
      });
      setRecurringDeleteModal({ open: false, bookingId: null, dateStr: null });
    } catch (err) {
      console.error("Error adding exception:", err);
    }
  };

  const handleDeleteUserBookingsClick = (targetName) => {
    setConfirmModal({
      open: true,
      title: 'מחיקת כל ההזמנות',
      message: `האם למחוק את כל ההזמנות של ${targetName}? פעולה זו אינה הפיכה.`,
      onConfirm: async () => {
        setLoading(true);
        try {
          const userBookings = bookings.filter(b => b.userName === targetName);
          const batch = writeBatch(db);
          userBookings.forEach(b => {
            const ref = doc(db, 'artifacts', appId, 'public', 'data', 'room_bookings', b.id);
            batch.delete(ref);
          });
          await batch.commit();
          setConfirmModal({ open: false, title: '', message: '', onConfirm: null });
        } catch (err) {
          console.error(err);
        } finally {
          setLoading(false);
        }
      }
    });
  };

  // --- Render (Identical to previous, skipping repetition for brevity in this specific file if mostly unchanged, but for full production file I include all) ---
  const renderBookingsInCell = (roomId, currentGridHour, dateStr) => {
    const cellStart = currentGridHour;
    const cellEnd = currentGridHour + 1;
    const dayOfWeek = new Date(dateStr).getDay();

    const relevantBookings = bookings.filter(b => {
       if (b.roomId !== roomId) return false;
       if (b.isRecurring) {
         if (b.dayOfWeek !== dayOfWeek) return false;
         if (b.date > dateStr) return false; 
         if (b.recurringEndDate && b.recurringEndDate < dateStr) return false; 
         if (b.exceptions && b.exceptions.includes(dateStr)) return false; 
       } else {
         if (b.date !== dateStr) return false;
       }
       return (b.startHour < cellEnd) && (b.endHour > cellStart);
    });

    return relevantBookings.map(b => {
      const visualStart = Math.max(b.startHour, cellStart);
      const visualEnd = Math.min(b.endHour, cellEnd);
      const topPercent = (visualStart - cellStart) * 100;
      const heightPercent = (visualEnd - visualStart) * 100;
      
      const isMine = b.userEmail === email || b.userName === displayName;
      const canDelete = isMine || isAdmin;
      const showHeader = (visualStart === b.startHour) || (visualStart === cellStart);

      return (
        <div 
          key={b.id}
          className={`absolute left-1 right-1 rounded px-1.5 py-0.5 text-xs shadow-sm overflow-hidden z-10 border pointer-events-auto
            ${isMine ? 'bg-blue-100 border-blue-300 text-blue-900' : 'bg-slate-100 border-slate-300 text-slate-600'}
            ${b.isRecurring ? 'border-double border-2' : ''}
          `}
          style={{ top: `${topPercent}%`, height: `calc(${heightPercent}% - 1px)`, minHeight: '20px' }}
          title={`${floatToTimeString(b.startHour)} - ${floatToTimeString(b.endHour)} | ${b.userName}`}
          onClick={(e) => e.stopPropagation()}
        >
          {showHeader && (
            <div className="flex flex-col h-full relative">
              <div className="flex justify-between items-center font-bold">
                 <span className="truncate">{b.userName}</span>
                 {canDelete && (
                   <button onClick={(e) => handleDeleteBookingClick(b.id, dateStr, e)} className="text-red-500 hover:text-red-700 bg-white/90 hover:bg-white rounded p-0.5 shadow-sm z-20 transition-all cursor-pointer border border-transparent hover:border-red-200">
                     <Trash2 size={12} />
                   </button>
                 )}
              </div>
              <div className="flex justify-between items-center text-[9px] opacity-80 mt-auto sm:mt-0">
                 <span>{floatToTimeString(b.startHour)} - {floatToTimeString(b.endHour)}</span>
                 {b.isRecurring && <Repeat size={8} />}
              </div>
              {isMine && b.note && <div className="hidden sm:block text-[9px] truncate border-t border-black/10 mt-0.5 pt-0.5">{b.note}</div>}
            </div>
          )}
        </div>
      );
    });
  };

  if (!isLoggedIn) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4" dir="rtl">
        <div className="bg-white p-8 rounded-2xl shadow-xl w-full max-w-md text-center relative">
          <button onClick={() => setShowAdminLogin(true)} className="absolute top-4 left-4 text-slate-300 hover:text-slate-500"><Shield size={16} /></button>
          <div className="flex justify-center mb-4">
            <img src="https://static.wixstatic.com/media/a2951c_d985940c95dd41fc8af4b7771c2b0b60~mv2.png" alt="לוגו" className="h-32 object-contain"/>
          </div>
          <h1 className="text-2xl font-bold text-slate-800 mb-2">ברוכים הבאים לשפ"ח חוף הכרמל</h1>
          <p className="text-slate-500 mb-6 text-sm">המערכת פתוחה לצוות המורשה בלבד. אנא הזדהו.</p>
          <form onSubmit={handleUserLogin} className="space-y-4 text-right">
            <div><label className="text-xs font-bold text-slate-500 mr-1">שם מלא</label><input type="text" value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="לדוגמה: ישראל ישראלי" className="w-full p-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none" required /></div>
            <div><label className="text-xs font-bold text-slate-500 mr-1">אימייל</label><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="email@example.com" className="w-full p-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none" required /></div>
            {loginError && <div className="text-red-500 text-sm">{loginError}</div>}
            <button type="submit" disabled={loginLoading} className="w-full bg-blue-600 text-white py-3 rounded-lg font-medium hover:bg-blue-700 transition disabled:opacity-50">{loginLoading ? 'בודק הרשאות...' : 'כניסה למערכת'}</button>
          </form>
        </div>
        {showAdminLogin && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4 backdrop-blur-sm">
            <div className="bg-white p-6 rounded-xl shadow-2xl w-full max-w-sm">
              <h3 className="text-lg font-bold mb-4 flex items-center gap-2"><Shield size={20} className="text-purple-600"/>כניסת מנהל</h3>
              <form onSubmit={handleAdminLogin}>
                <input type="password" placeholder="סיסמה" className="w-full border p-2 rounded mb-4 text-left" value={adminPasswordInput} onChange={(e) => setAdminPasswordInput(e.target.value)} autoFocus />
                {adminLoginError && <div className="text-red-500 text-sm mb-4 bg-red-50 p-2 rounded border border-red-100 flex items-center gap-2"><XCircle size={14} />{adminLoginError}</div>}
                <div className="flex gap-2"><button type="button" onClick={() => setShowAdminLogin(false)} className="flex-1 py-2 text-slate-500 hover:bg-slate-100 rounded">ביטול</button><button type="submit" className="flex-1 py-2 bg-purple-600 text-white rounded hover:bg-purple-700">כניסה</button></div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 font-sans pb-20 select-none" dir="rtl">
      <header className="bg-white shadow-sm sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-4 py-3">
          <div className="flex flex-col lg:flex-row justify-between items-center gap-4">
            <div className="flex items-center gap-3 w-full lg:w-auto">
              <img src="https://static.wixstatic.com/media/a2951c_d985940c95dd41fc8af4b7771c2b0b60~mv2.png" alt="לוגו" className="h-12 w-auto" />
              <div>
                <h1 className="font-bold text-lg leading-tight flex items-center gap-2">שפ"ח חוף הכרמל {isAdmin && <span className="bg-purple-100 text-purple-700 text-xs px-2 py-0.5 rounded-full border border-purple-200">מנהל</span>}</h1>
                <p className="text-sm text-slate-500 flex items-center gap-1"><User size={12} />{displayName}</p>
              </div>
              <div className="mr-auto lg:mr-6 flex gap-3 text-xs">
                {isAdmin ? <button onClick={() => setShowUserManage(true)} className="text-purple-600 hover:text-purple-800 font-bold bg-purple-50 px-3 py-1 rounded-full border border-purple-100">הגדרות וניהול</button> : <button onClick={() => setShowAdminLogin(true)} className="text-slate-400 hover:text-slate-600"><Lock size={14} /></button>}
                <button onClick={() => { localStorage.removeItem('psych_app_username'); localStorage.removeItem('psych_app_email'); setIsLoggedIn(false); setIsAdmin(false); setDisplayName(''); setEmail(''); }} className="text-red-500 hover:text-red-700"><LogOut size={14} /></button>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row items-center gap-3 bg-slate-100/50 p-1.5 rounded-xl border border-slate-200">
              <div className="flex bg-white rounded-lg shadow-sm p-1">
                <button onClick={() => setViewMode('day')} className={`px-3 py-1.5 rounded-md flex items-center gap-2 text-sm font-medium transition ${viewMode === 'day' ? 'bg-blue-50 text-blue-700' : 'text-slate-500 hover:bg-slate-50'}`}><CalendarDays size={16} /> יומי</button>
                <button onClick={() => setViewMode('week')} className={`px-3 py-1.5 rounded-md flex items-center gap-2 text-sm font-medium transition ${viewMode === 'week' ? 'bg-blue-50 text-blue-700' : 'text-slate-500 hover:bg-slate-50'}`}><CalendarRange size={16} /> שבועי</button>
              </div>
              <div className="w-px h-8 bg-slate-300 hidden sm:block"></div>
              <div className="flex items-center gap-2">
                <button onClick={() => handleDateChange(- (viewMode === 'week' ? 7 : 1))} className="p-1.5 hover:bg-white rounded-md transition shadow-sm bg-white border border-slate-200"><ChevronRight size={18} /></button>
                <div className="flex flex-col items-center min-w-[140px]">
                  <div className="px-2 text-center">
                    <span className="block font-bold text-sm">{viewMode === 'day' ? getFullDayName(selectedDate) : 'שבוע נוכחי'}</span>
                    <span className="text-xs text-slate-500 font-mono">{viewMode === 'day' ? selectedDate.split('-').reverse().join('/') : `${selectedDate.split('-').reverse().join('/')}`}</span>
                  </div>
                  <button onClick={jumpToToday} className="text-[10px] text-blue-600 hover:underline mt-0.5 font-medium flex items-center gap-1"><Calendar size={10} />היום</button>
                </div>
                <button onClick={() => handleDateChange((viewMode === 'week' ? 7 : 1))} className="p-1.5 hover:bg-white rounded-md transition shadow-sm bg-white border border-slate-200"><ChevronLeft size={18} /></button>
              </div>
            </div>
             <div className="hidden lg:flex gap-4 text-xs text-slate-400">
              <div className="flex items-center gap-1"><div className="w-2 h-2 rounded-full bg-blue-500"></div>רגיל</div>
              <div className="flex items-center gap-1"><div className="w-2 h-2 rounded-full bg-purple-500"></div>טיפול</div>
              <div className="flex items-center gap-1"><div className="w-2 h-2 rounded-full bg-orange-500"></div>ישיבות</div>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-4">
        {viewMode === 'week' && (
          <div className="mb-4 flex overflow-x-auto pb-2 gap-2">
            {ROOMS.map(room => (
              <button key={room.id} onClick={() => setSelectedRoomForWeek(room.id)} className={`flex items-center gap-2 px-4 py-2 rounded-full border transition whitespace-nowrap ${selectedRoomForWeek === room.id ? 'bg-slate-800 text-white border-slate-800 shadow-md' : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'}`}>
                <room.icon size={14} />
                <span className="font-medium text-sm">{room.name}</span>
              </button>
            ))}
          </div>
        )}

        <div className="bg-white rounded-xl shadow border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <div className="min-w-[800px]">
              <div className="grid grid-cols-[80px_repeat(7,1fr)] bg-slate-50 border-b border-slate-200">
                <div className="p-3 border-l border-slate-200 flex justify-center text-slate-400"><Clock size={18} /></div>
                {viewMode === 'day' ? ROOMS.map(room => (
                  <div key={room.id} className={`p-2 text-center border-l border-slate-100 last:border-l-0 ${room.type !== 'regular' ? 'bg-slate-100/50' : ''}`}>
                    <div className={`inline-flex p-1.5 rounded-md mb-1 ${room.color}`}><room.icon size={16} /></div>
                    <div className="font-bold text-xs truncate">{room.name}</div>
                  </div>
                )) : getWeekDates(selectedDate).map((date, i) => (
                  <div key={date} className={`p-2 text-center border-l border-slate-100 last:border-l-0 ${date === formatDate(new Date()) ? 'bg-blue-50' : ''}`}>
                    <div className="font-bold text-slate-700">{getDayName(i)}</div>
                    <div className="text-xs text-slate-400 font-mono">{date.split('-')[2]}/{date.split('-')[1]}</div>
                  </div>
                ))}
              </div>

              {GRID_HOURS.map(hour => (
                <div key={hour} className="grid grid-cols-[80px_repeat(7,1fr)] border-b border-slate-100 last:border-b-0">
                  <div className="p-2 border-l border-slate-200 text-center text-xs font-bold text-slate-400 flex items-start justify-center pt-2 relative">
                    <span className="-translate-y-1/2 bg-white px-1">{floatToTimeString(hour)}</span>
                  </div>
                  {viewMode === 'day' ? ROOMS.map(room => (
                    <div 
                      key={room.id} 
                      className={`border-l border-slate-100 last:border-l-0 relative h-16 group`}
                      title={`${room.name} - ${floatToTimeString(hour)}`}
                    >
                      <div className={`absolute top-0 left-0 right-0 h-1/2 transition-colors border-b border-slate-50/50 ${dragSelection && dragSelection.roomId === room.id && dragSelection.date === selectedDate && hour >= Math.min(dragSelection.startHour, dragSelection.currentHour) && hour <= Math.max(dragSelection.startHour, dragSelection.currentHour) ? 'bg-blue-100' : 'hover:bg-slate-50'}`} onMouseDown={() => handleMouseDown(room.id, selectedDate, hour)} onMouseEnter={() => handleMouseEnter(room.id, selectedDate, hour)} />
                      <div className={`absolute bottom-0 left-0 right-0 h-1/2 transition-colors ${dragSelection && dragSelection.roomId === room.id && dragSelection.date === selectedDate && (hour + 0.5) >= Math.min(dragSelection.startHour, dragSelection.currentHour) && (hour + 0.5) <= Math.max(dragSelection.startHour, dragSelection.currentHour) ? 'bg-blue-100' : 'hover:bg-slate-50'}`} onMouseDown={() => handleMouseDown(room.id, selectedDate, hour + 0.5)} onMouseEnter={() => handleMouseEnter(room.id, selectedDate, hour + 0.5)} />
                      {renderBookingsInCell(room.id, hour, selectedDate)}
                    </div>
                  )) : getWeekDates(selectedDate).map(date => (
                    <div 
                      key={date} 
                      className={`border-l border-slate-100 last:border-l-0 relative h-16 group`}
                      title={`${ROOMS.find(r=>r.id===selectedRoomForWeek).name} - ${date} - ${floatToTimeString(hour)}`}
                    >
                       <div className={`absolute top-0 left-0 right-0 h-1/2 transition-colors border-b border-slate-50/50 ${dragSelection && dragSelection.roomId === selectedRoomForWeek && dragSelection.date === date && hour >= Math.min(dragSelection.startHour, dragSelection.currentHour) && hour <= Math.max(dragSelection.startHour, dragSelection.currentHour) ? 'bg-blue-100' : 'hover:bg-slate-50'}`} onMouseDown={() => handleMouseDown(selectedRoomForWeek, date, hour)} onMouseEnter={() => handleMouseEnter(selectedRoomForWeek, date, hour)} />
                       <div className={`absolute bottom-0 left-0 right-0 h-1/2 transition-colors ${dragSelection && dragSelection.roomId === selectedRoomForWeek && dragSelection.date === date && (hour + 0.5) >= Math.min(dragSelection.startHour, dragSelection.currentHour) && (hour + 0.5) <= Math.max(dragSelection.startHour, dragSelection.currentHour) ? 'bg-blue-100' : 'hover:bg-slate-50'}`} onMouseDown={() => handleMouseDown(selectedRoomForWeek, date, hour + 0.5)} onMouseEnter={() => handleMouseEnter(selectedRoomForWeek, date, hour + 0.5)} />
                       {renderBookingsInCell(selectedRoomForWeek, hour, date)}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      </main>

      {/* Admin Login Modal (For Re-auth inside app) */}
      {showAdminLogin && isLoggedIn && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4 backdrop-blur-sm">
          <div className="bg-white p-6 rounded-xl shadow-2xl w-full max-w-sm">
            <h3 className="text-lg font-bold mb-4 flex items-center gap-2"><Shield size={20} className="text-purple-600"/>כניסת מנהל</h3>
            <form onSubmit={handleAdminLogin}>
              <input type="password" placeholder="סיסמה" className="w-full border p-2 rounded mb-4 text-left" value={adminPasswordInput} onChange={(e) => setAdminPasswordInput(e.target.value)} autoFocus />
              {adminLoginError && <div className="text-red-500 text-sm mb-4 bg-red-50 p-2 rounded border border-red-100 flex items-center gap-2"><XCircle size={14} />{adminLoginError}</div>}
              <div className="flex gap-2"><button type="button" onClick={() => setShowAdminLogin(false)} className="flex-1 py-2 text-slate-500 hover:bg-slate-100 rounded">ביטול</button><button type="submit" className="flex-1 py-2 bg-purple-600 text-white rounded hover:bg-purple-700">כניסה</button></div>
            </form>
          </div>
        </div>
      )}

      {/* Admin Management Modal */}
      {showUserManage && isAdmin && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4 backdrop-blur-sm">
          <div className="bg-white p-6 rounded-xl shadow-2xl w-full max-w-2xl max-h-[80vh] flex flex-col">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-lg font-bold flex items-center gap-2"><Settings size={20} className="text-purple-600"/>הגדרות וניהול</h3>
              <button onClick={() => setShowUserManage(false)}><XCircle className="text-slate-400 hover:text-slate-600" /></button>
            </div>
            
            <div className="flex border-b border-slate-200 mb-4 overflow-x-auto">
              <button onClick={() => setManageTab('emails')} className={`px-4 py-2 text-sm font-medium whitespace-nowrap ${manageTab === 'emails' ? 'text-purple-600 border-b-2 border-purple-600' : 'text-slate-500 hover:text-slate-700'}`}>כתובות מייל מורשות</button>
              <button onClick={() => setManageTab('users')} className={`px-4 py-2 text-sm font-medium whitespace-nowrap ${manageTab === 'users' ? 'text-purple-600 border-b-2 border-purple-600' : 'text-slate-500 hover:text-slate-700'}`}>ניהול הזמנות</button>
              <button onClick={() => setManageTab('password')} className={`px-4 py-2 text-sm font-medium whitespace-nowrap ${manageTab === 'password' ? 'text-purple-600 border-b-2 border-purple-600' : 'text-slate-500 hover:text-slate-700'}`}>שינוי סיסמה</button>
            </div>

            <div className="overflow-y-auto flex-1">
              {manageTab === 'emails' && (
                <div>
                   <div className="flex gap-2 mb-4 bg-purple-50 p-3 rounded-lg">
                    <input type="email" placeholder="הוסף כתובת מייל חדשה..." className="flex-1 p-2 border rounded border-purple-200 outline-none text-sm" value={newEmailInput} onChange={(e) => setNewEmailInput(e.target.value)} />
                    <button onClick={handleAddEmail} className="bg-purple-600 text-white px-4 py-2 rounded font-medium hover:bg-purple-700 text-sm flex items-center gap-2"><UserPlus size={16}/> הוסף</button>
                   </div>
                   <div className="space-y-2">
                     {allowedEmails.length === 0 && <p className="text-center text-slate-400 py-4">אין כתובות מורשות. המערכת חסומה.</p>}
                     {allowedEmails.map(item => (
                       <div key={item.id} className="flex justify-between items-center p-3 bg-white border border-slate-100 rounded shadow-sm hover:border-slate-300 transition">
                         <div className="flex items-center gap-3"><div className="bg-green-100 p-2 rounded-full text-green-600"><Mail size={16}/></div><span className="font-mono text-sm">{item.email}</span></div>
                         <button onClick={() => handleDeleteEmail(item.id)} className="text-red-400 hover:text-red-600 p-2 hover:bg-red-50 rounded"><Trash2 size={16}/></button>
                       </div>
                     ))}
                   </div>
                </div>
              )}
              {manageTab === 'users' && (
                <div className="space-y-3">
                  {usersList.length === 0 ? <p className="text-slate-500 text-center">אין הזמנות פעילות במערכת</p> : 
                  usersList.map(uName => (
                    <div key={uName} className="flex justify-between items-center p-3 bg-slate-50 rounded-lg border border-slate-100">
                      <span className="font-medium">{uName}</span>
                      <button onClick={() => handleDeleteUserBookingsClick(uName)} className="text-red-500 hover:bg-red-50 px-3 py-1 rounded text-sm border border-red-200 hover:border-red-300 transition">מחק את כל ההזמנות</button>
                    </div>
                  ))}
                </div>
              )}
              {manageTab === 'password' && (
                 <div className="p-4 bg-slate-50 rounded-lg border border-slate-100">
                   <h4 className="font-bold mb-4 flex items-center gap-2"><Key size={16} /> שינוי סיסמת מנהל</h4>
                   <div className="flex gap-2">
                     <input type="text" placeholder="סיסמה חדשה..." className="flex-1 p-2 border rounded border-slate-300 outline-none" value={newAdminPassword} onChange={(e) => setNewAdminPassword(e.target.value)} />
                     <button onClick={handleChangeAdminPassword} className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700 font-bold">שמור</button>
                   </div>
                   <p className="text-xs text-slate-400 mt-2">הסיסמה תשמר במערכת ותשמש לכל כניסות המנהל העתידיות.</p>
                   {settingsMsg.text && <div className={`mt-4 p-2 rounded text-sm flex items-center gap-2 ${settingsMsg.type === 'success' ? 'bg-green-50 text-green-700 border border-green-200' : 'bg-red-50 text-red-700 border border-red-200'}`}>{settingsMsg.type === 'success' ? <Check size={14} /> : <XCircle size={14} />}{settingsMsg.text}</div>}
                 </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Confirmation/Conflict Modals (Assuming included similar to previous for brevity) */}
      {confirmModal.open && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4 backdrop-blur-sm" onMouseUp={(e) => e.stopPropagation()}>
          <div className="bg-white p-6 rounded-xl shadow-2xl w-full max-w-sm animate-in fade-in zoom-in duration-200">
            <h3 className="text-lg font-bold mb-2 flex items-center gap-2 text-slate-800"><AlertTriangle className="text-red-500" size={20} />{confirmModal.title}</h3>
            <p className="text-slate-600 mb-6">{confirmModal.message}</p>
            <div className="flex gap-3"><button onClick={() => setConfirmModal({ ...confirmModal, open: false })} className="flex-1 py-2 text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg font-medium transition">ביטול</button><button onClick={confirmModal.onConfirm} className="flex-1 py-2 bg-red-600 text-white hover:bg-red-700 rounded-lg font-bold shadow-lg shadow-red-200 transition">אישור</button></div>
          </div>
        </div>
      )}

      {conflictModal.open && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4 backdrop-blur-sm" onMouseUp={(e) => e.stopPropagation()}>
          <div className="bg-white p-6 rounded-xl shadow-2xl w-full max-w-sm animate-in fade-in zoom-in duration-200">
            <h3 className="text-lg font-bold mb-2 flex items-center gap-2 text-orange-600"><AlertTriangle size={20} />נמצאו התנגשויות עתידיות</h3>
            <p className="text-slate-600 mb-4 text-sm">החדר תפוס בחלק מהתאריכים בסדרה:</p>
            <div className="max-h-32 overflow-y-auto mb-4 bg-orange-50 p-2 rounded border border-orange-100 text-xs">
              {conflictModal.conflicts.map(date => (<div key={date} className="flex items-center gap-2 text-orange-800 font-mono mb-1"><CalendarX size={12} />{date.split('-').reverse().join('/')}</div>))}
            </div>
            <p className="text-slate-600 mb-6 text-sm font-medium">האם לשריין את הסדרה בכל שאר התאריכים (ולדלג על התפוסים)?</p>
            <div className="flex gap-3"><button onClick={() => setConflictModal({ open: false, conflicts: [], pendingBooking: null })} className="flex-1 py-2 text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg font-medium transition">ביטול הכל</button><button onClick={handleConfirmWithConflicts} className="flex-1 py-2 bg-orange-600 text-white hover:bg-orange-700 rounded-lg font-bold shadow-lg shadow-orange-200 transition">כן, אשר חלקית</button></div>
          </div>
        </div>
      )}

      {recurringDeleteModal.open && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4 backdrop-blur-sm" onMouseUp={(e) => e.stopPropagation()}>
          <div className="bg-white p-6 rounded-xl shadow-2xl w-full max-w-sm animate-in fade-in zoom-in duration-200">
            <h3 className="text-lg font-bold mb-4 flex items-center gap-2 text-slate-800"><Repeat className="text-indigo-600" size={20} />מחיקת הזמנה קבועה</h3>
            <p className="text-slate-600 mb-6 text-sm">זוהי הזמנה קבועה. מה ברצונך לעשות?</p>
            <div className="space-y-3">
              <button onClick={handleDeleteSpecificInstance} className="w-full flex items-center gap-3 p-3 border border-slate-200 rounded-lg hover:bg-slate-50 transition text-left group"><div className="bg-orange-100 text-orange-600 p-2 rounded-full group-hover:bg-orange-200"><CalendarX size={18}/></div><div><div className="font-bold text-slate-800 text-sm">מחיקת אירוע זה בלבד</div><div className="text-xs text-slate-500">הסדרה תמשיך, למעט בתאריך זה</div></div></button>
              <button onClick={handleDeleteSeries} className="w-full flex items-center gap-3 p-3 border border-red-200 rounded-lg hover:bg-red-50 transition text-left group"><div className="bg-red-100 text-red-600 p-2 rounded-full group-hover:bg-red-200"><Trash2 size={18}/></div><div><div className="font-bold text-red-900 text-sm">מחיקת כל הסדרה</div><div className="text-xs text-red-700/70">כל האירועים העתידיים יימחקו</div></div></button>
              <button onClick={() => setRecurringDeleteModal({ open: false, bookingId: null, dateStr: null })} className="w-full py-2 text-slate-500 hover:text-slate-700 text-sm font-medium mt-2">ביטול</button>
            </div>
          </div>
        </div>
      )}

      {/* Booking Modal */}
      {bookingModal.open && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden animate-in fade-in zoom-in duration-200" onMouseUp={(e) => e.stopPropagation()}>
            <div className="bg-blue-600 p-4 text-white flex justify-between items-center">
              <h3 className="font-bold text-lg">הזמנת חדר</h3>
              <button onClick={() => setBookingModal({ ...bookingModal, open: false })} className="hover:bg-blue-700 p-1 rounded-full transition"><XCircle size={24} /></button>
            </div>
            
            <div className="p-6">
              <div className="mb-6 space-y-4">
                <div className="flex justify-between items-start">
                  <div>
                    <label className="text-xs font-bold text-slate-400 block mb-1">חדר</label>
                    <div className="font-bold text-lg text-slate-800">{ROOMS.find(r => r.id === bookingModal.roomId)?.name}</div>
                  </div>
                  <div className="text-right">
                    <label className="text-xs font-bold text-slate-400 block mb-1">תאריך</label>
                    <div className="text-blue-600 font-medium bg-blue-50 px-2 py-1 rounded">
                      {formatDisplayDate(bookingModal.date || selectedDate)}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-bold text-slate-400 block mb-1">משעה</label>
                    <input type="time" value={bookingModal.startTimeStr} onChange={(e) => setBookingModal({...bookingModal, startTimeStr: e.target.value})} className="w-full p-2 border border-slate-300 rounded focus:ring-2 focus:ring-blue-500 bg-white font-mono text-center" />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-400 block mb-1">עד שעה</label>
                    <input type="time" value={bookingModal.endTimeStr} onChange={(e) => setBookingModal({...bookingModal, endTimeStr: e.target.value})} className="w-full p-2 border border-slate-300 rounded focus:ring-2 focus:ring-blue-500 bg-white font-mono text-center" />
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  <div className="flex items-center gap-3 p-3 bg-indigo-50 rounded-lg border border-indigo-100 cursor-pointer hover:bg-indigo-100/50 transition" onClick={() => setIsRecurring(!isRecurring)}>
                    <div className={`w-5 h-5 rounded border flex items-center justify-center transition ${isRecurring ? 'bg-indigo-600 border-indigo-600' : 'bg-white border-slate-300'}`}>{isRecurring && <CheckCircle size={14} className="text-white" />}</div>
                    <div>
                      <div className="font-bold text-sm text-indigo-900 flex items-center gap-1"><Repeat size={14} />שריון קבוע</div>
                      <div className="text-xs text-indigo-700">יחזור בכל יום {getDayName(new Date(bookingModal.date || selectedDate).getDay())}</div>
                    </div>
                  </div>

                  {isRecurring && (
                    <div className="flex items-center gap-2 p-3 bg-slate-50 rounded-lg border border-slate-100 animate-in slide-in-from-top-2">
                      <CalendarOff size={16} className="text-slate-400"/>
                      <div className="flex-1">
                        <label className="text-xs font-bold text-slate-500 block mb-1">סיום חזרה (אופציונלי)</label>
                        <input type="date" min={selectedDate} value={recurringEndDate} onChange={(e) => setRecurringEndDate(e.target.value)} className="w-full p-1 bg-white border border-slate-200 rounded text-sm" />
                      </div>
                    </div>
                  )}
                </div>

                <div>
                   <label className="text-xs font-bold text-slate-400 block mb-1 flex items-center gap-1"><StickyNote size={12}/>הערה אישית (גלוי לך בלבד)</label>
                   <textarea value={noteInput} onChange={(e) => setNoteInput(e.target.value)} placeholder="הערה לשימוש עצמי..." className="w-full p-2 border border-slate-300 rounded focus:ring-2 focus:ring-blue-500 bg-white text-sm h-20 resize-none"/>
                </div>
              </div>

              {errorMsg && <div className="bg-red-50 text-red-600 p-3 rounded-lg text-sm mb-4 border border-red-100">{errorMsg}</div>}

              <div className="flex gap-3">
                <button onClick={() => setBookingModal({ ...bookingModal, open: false })} className="flex-1 py-3 text-slate-600 font-medium hover:bg-slate-50 rounded-xl transition">ביטול</button>
                <button onClick={initiateBooking} disabled={loading} className="flex-1 bg-blue-600 text-white py-3 rounded-xl font-bold hover:bg-blue-700 transition shadow-lg shadow-blue-200">{loading ? 'שומר...' : 'אשר הזמנה'}</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}