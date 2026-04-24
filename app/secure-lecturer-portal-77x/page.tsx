'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
const supabase = createClient(supabaseUrl, supabaseKey);

export default function AdminPortal() {
  const router = useRouter();
  const [isLoadingSession, setIsLoadingSession] = useState(true);

  const [videos, setVideos] = useState<any[]>([]);
  const [codes, setCodes] = useState<any[]>([]);
  const [alertsCount, setAlertsCount] = useState(0);
  const [alerts, setAlerts] = useState<any[]>([]);
  const [accessLogs, setAccessLogs] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<'videos' | 'alerts'>('videos');

  const [toast, setToast] = useState<{message: string, type: 'success' | 'error'} | null>(null);
  const showToast = (message: string, type: 'success' | 'error') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const [isLoading, setIsLoading] = useState(false);
  const [expandedVideoId, setExpandedVideoId] = useState<string | null>(null);
  const [codeCountInputs, setCodeCountInputs] = useState<Record<string, string>>({});

  // Modals state
  const [showAddVideoModal, setShowAddVideoModal] = useState(false);
  const [newVideoTitle, setNewVideoTitle] = useState('');
  const [newVideoUrl, setNewVideoUrl] = useState('');

  useEffect(() => {
    let isMounted = true;

    const checkSession = async () => {
      // 1. المحاولة الأولى لجلب الجلسة
      const { data: { session } } = await supabase.auth.getSession();
      
      if (session && isMounted) {
        setIsLoadingSession(false);
        fetchData();
      }
    };

    checkSession();

    // 2. مراقبة حالة الجلسة (عشان لو المتصفح أخد وقت في قراءة البيانات من الذاكرة)
    const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || !session) {
        if (isMounted) router.replace('/secure-lecturer-portal-77x/the-gate-007');
      } else if (session && isMounted) {
        setIsLoadingSession(false);
        fetchData(); // جلب البيانات عند التأكد من وجود الجلسة
      }
    });

    return () => {
      isMounted = false;
      authListener.subscription.unsubscribe();
    };
  }, [router]);

  const fetchData = async () => {
    setIsLoading(true);
    try {
      const [vidRes, codeRes, alertsRes, alertsDataRes, logsRes] = await Promise.all([
        supabase.from('videos').select('*').order('created_at', { ascending: false }),
        supabase.from('codes').select('*, trainees(*)').order('generated_at', { ascending: false }),
        supabase.from('security_alerts').select('*', { count: 'exact', head: true }),
        supabase.from('security_alerts').select('*').order('last_attempt_at', { ascending: false }),
        supabase.from('access_logs').select('*').order('timestamp', { ascending: false }).limit(50)
      ]);

      console.log('fetchData - videos:', vidRes.data?.length, 'codes:', codeRes.data?.length, 'codes error:', codeRes.error);
      if (vidRes.data) setVideos(vidRes.data);
      if (codeRes.data) setCodes(codeRes.data);
      if (codeRes.error) console.error('Error fetching codes:', codeRes.error);
      if (alertsRes.count !== null) setAlertsCount(alertsRes.count);
      if (alertsDataRes.data) setAlerts(alertsDataRes.data);
      if (logsRes.data) setAccessLogs(logsRes.data);
    } catch (error) {
      console.error('Error fetching data:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchCodesForVideo = async (videoId: string) => {
    try {
      const { data, error } = await supabase
        .from('codes')
        .select('*, trainees(*)')
        .eq('video_id', videoId)
        .order('generated_at', { ascending: false });

      console.log('fetchCodesForVideo -', videoId, 'result:', data?.length, 'error:', error);
      if (error) {
        console.error('Error fetching codes for video:', error);
        return;
      }
      if (data) {
        // Merge: replace codes for this video, keep codes for other videos
        setCodes((prev) => [
          ...prev.filter((c) => String(c.video_id) !== String(videoId)),
          ...data
        ]);
      }
    } catch (err) {
      console.error('Unexpected error fetching codes for video:', err);
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.replace('/secure-lecturer-portal-77x/the-gate-007');
  };

  const handleAddVideo = async () => {
    if (!newVideoTitle || !newVideoUrl) {
      showToast('يرجى تعبئة جميع الحقول', 'error');
      return;
    }
    setIsLoading(true);

    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      showToast('Error: No active session token found.', 'error');
      setIsLoading(false);
      return;
    }

    const { error } = await supabase.from('videos').insert([
      { title: newVideoTitle, bunny_url: newVideoUrl }
    ]);
    if (!error) {
      setShowAddVideoModal(false);
      setNewVideoTitle('');
      setNewVideoUrl('');
      showToast('تمت إضافة الفيديو بنجاح', 'success');
      fetchData();
    } else {
      showToast('Error: ' + error.message, 'error');
    }
    setIsLoading(false);
  };

  const handleGenerateCodes = async (videoId: string) => {
    const rawInput = codeCountInputs[videoId];
    const count = parseInt(rawInput || '1', 10);
    if (isNaN(count) || count <= 0) return;

    setIsLoading(true);
    try {
      const newCodes = [];
      for (let i = 0; i < count; i++) {
        const code = Math.random().toString(36).substring(2, 12).toUpperCase();
        newCodes.push({ code, status: 'new', video_id: videoId });
      }

      const { error } = await supabase.from('codes').insert(newCodes);
      if (error) {
        console.error('Code generation failed:', error);
        showToast('Error: ' + error.message, 'error');
        return;
      }

      let ip = 'Unknown';
      try {
        const ipRes = await fetch('https://api.ipify.org?format=json');
        const ipData = await ipRes.json();
        ip = ipData.ip;
      } catch (e) {}

      await supabase.from('access_logs').insert([{
        event_type: 'code_generated',
        ip_address: ip,
        details: `Generated ${count} codes for video ${videoId}`
      }]);

      // Expand accordion and re-fetch so codes appear instantly
      setExpandedVideoId(videoId);
      setCodeCountInputs((prev) => ({ ...prev, [videoId]: '' }));
      await fetchData();
      showToast(`تم توليد ${count} كود بنجاح`, 'success');
    } catch (err: any) {
      console.error('Unexpected error generating codes:', err);
      showToast('Error: ' + (err.message || 'Unknown error'), 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const handleDeleteVideo = async (videoId: string) => {
    const confirmed = window.confirm('هل أنت متأكد من حذف هذا الفيديو وجميع أكواده؟');
    if (!confirmed) return;

    setIsLoading(true);
    try {
      // Delete associated codes first (in case no cascade)
      await supabase.from('codes').delete().eq('video_id', videoId);
      const { error } = await supabase.from('videos').delete().eq('id', videoId);
      if (error) {
        console.error('Delete video failed:', error);
        showToast('Error: ' + error.message, 'error');
        return;
      }
      // Update UI state directly for instant feedback
      setVideos((prev) => prev.filter((v) => v.id !== videoId));
      setCodes((prev) => prev.filter((c) => c.video_id !== videoId));
      if (expandedVideoId === videoId) setExpandedVideoId(null);
      showToast('تم حذف الفيديو بنجاح', 'success');
    } catch (err: any) {
      console.error('Unexpected error deleting video:', err);
      showToast('Error: ' + (err.message || 'Unknown error'), 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const handleDeleteCode = async (codeId: string) => {
    const confirmed = window.confirm('هل أنت متأكد من حذف هذا الكود؟');
    if (!confirmed) return;

    setIsLoading(true);
    try {
      const { error } = await supabase.from('codes').delete().eq('id', codeId);
      if (error) {
        console.error('Delete code failed:', error);
        showToast('Error: ' + error.message, 'error');
        return;
      }
      // Update UI state directly for instant feedback
      setCodes((prev) => prev.filter((c) => c.id !== codeId));
      showToast('تم حذف الكود بنجاح', 'success');
    } catch (err: any) {
      console.error('Unexpected error deleting code:', err);
      showToast('Error: ' + (err.message || 'Unknown error'), 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const handleAllowReentry = async (codeStr: string, codeId: string) => {
    setIsLoading(true);
    const pin = Math.floor(100 + Math.random() * 900).toString();

    const { error } = await supabase
      .from('codes')
      .update({ status: 'pending_pin', pin_code: pin })
      .eq('code', codeStr);

    if (!error) {
      // تحديث الواجهة فوراً بدون عمل Refresh لعدم إغلاق القائمة
      setCodes(prev => prev.map(c => c.id === codeId ? { ...c, status: 'pending_pin', pin_code: pin } : c));
      showToast(`تم توليد رمز تأكيد جديد: ${pin}`, 'success');
      
      // تسجيل الحدث في اللوجات
      try {
        let ip = 'Unknown';
        const ipRes = await fetch('https://api.ipify.org?format=json');
        const ipData = await ipRes.json();
        ip = ipData.ip;
        await supabase.from('access_logs').insert([{
          event_type: 'pin_generated',
          ip_address: ip,
          device_info: `PIN ${pin} generated for code ${codeStr}`
        }]);
      } catch (e) {}
    } else {
      showToast('حدث خطأ أثناء التحديث', 'error');
    }
    setIsLoading(false);
  };

  const handleUnblock = async (ip: string) => {
    const confirm = window.confirm('هل أنت متأكد من فك الحظر عن هذا الحساب؟');
    if (!confirm) return;
    setIsLoading(true);
    try {
      const { error } = await supabase.from('security_alerts').delete().eq('ip_address', ip);
      if (error) {
        showToast('Error: ' + error.message, 'error');
      } else {
        showToast('تم فك الحظر بنجاح', 'success');
        fetchData();
      }
    } catch (err: any) {
      showToast('Error: ' + err.message, 'error');
    } finally {
      setIsLoading(false);
    }
  };

  if (isLoadingSession) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 font-body-md" dir="rtl">
        <span className="material-symbols-outlined animate-spin text-[48px] text-blue-600">refresh</span>
      </div>
    );
  }

  return (
    <div className="bg-slate-50 text-slate-900 min-h-screen font-body-md text-body-md overflow-x-hidden selection:bg-blue-500/30 selection:text-blue-900" dir="rtl">
      {/* Toast Notification */}
      {toast && (
        <div className={`fixed top-8 left-1/2 -translate-x-1/2 z-[100] px-6 py-3 rounded-full font-bold text-sm shadow-xl flex items-center gap-2 animate-bounce ${
          toast.type === 'success' ? 'bg-emerald-100 text-emerald-800 border border-emerald-200' : 'bg-red-100 text-red-800 border border-red-200'
        }`}>
          <span className="material-symbols-outlined text-[20px]">
            {toast.type === 'success' ? 'check_circle' : 'error'}
          </span>
          {toast.message}
        </div>
      )}

      {/* Ambient Background Gradients */}
      <div className="fixed inset-0 z-0 pointer-events-none opacity-40">
        <div className="absolute -top-[20%] -right-[10%] w-[50%] h-[50%] rounded-full bg-blue-400/20 blur-[120px]"></div>
        <div className="absolute top-[40%] -left-[20%] w-[60%] h-[60%] rounded-full bg-indigo-400/10 blur-[150px]"></div>
      </div>

      {/* SideNavBar */}
      <nav className="fixed h-screen w-[280px] right-0 top-0 border-l border-slate-200 bg-blue-50/90 backdrop-blur-2xl z-40 hidden md:flex flex-col py-8 shadow-[-10px_0_30px_-15px_rgba(0,0,0,0.1)]">
        <div className="px-6 mb-8 flex flex-col items-start gap-4">
          <h1 className="font-display-lg text-3xl font-bold text-blue-700 tracking-tighter">EduSecure</h1>
          <div className="flex items-center gap-3 w-full">
            <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center border border-slate-200">
              <span className="material-symbols-outlined text-blue-600">shield_person</span>
            </div>
            <div>
              <div className="font-headline-sm text-sm font-bold text-slate-900">بوابة الإدارة</div>
              <div className="font-caption text-xs text-slate-500 mt-1">صلاحيات كاملة</div>
            </div>
          </div>
        </div>
        
        <div className="flex-1 px-4 space-y-2">
          <button 
            onClick={() => setActiveTab('videos')}
            className={`flex items-center gap-3 px-4 py-3 transition-transform w-full text-right ${activeTab === 'videos' ? 'bg-blue-100 text-blue-700 border-r-4 border-blue-600 rounded-l-lg hover:translate-x-1' : 'text-slate-600 hover:bg-white rounded-lg hover:text-blue-700 hover:-translate-x-1'}`}
          >
            <span className="material-symbols-outlined">vpn_key</span>
            <span className="font-label-md text-sm font-bold">الفيديوهات والأكواد</span>
          </button>
          <button 
            onClick={() => setActiveTab('alerts')}
            className={`flex items-center gap-3 px-4 py-3 transition-transform w-full text-right ${activeTab === 'alerts' ? 'bg-blue-100 text-blue-700 border-r-4 border-blue-600 rounded-l-lg hover:translate-x-1' : 'text-slate-600 hover:bg-white rounded-lg hover:text-blue-700 hover:-translate-x-1'}`}
          >
            <span className="material-symbols-outlined">verified_user</span>
            <span className="font-label-md text-sm font-bold">التنبيهات الأمنية</span>
            {alertsCount > 0 && (
              <span className="mr-auto bg-red-100 text-red-600 text-xs px-2 py-0.5 rounded-full font-bold">{alertsCount}</span>
            )}
          </button>
          
          <div className="border-t border-slate-200 my-2 pt-2"></div>
          
          <button onClick={handleLogout} className="flex items-center gap-3 text-slate-600 px-4 py-3 hover:bg-red-50 rounded-lg hover:text-red-600 transition-all duration-200 hover:-translate-x-1 w-full text-right cursor-pointer">
            <span className="material-symbols-outlined text-red-500">logout</span>
            <span className="font-label-md text-sm font-bold text-red-600">تسجيل الخروج</span>
          </button>
        </div>
      </nav>

      {/* Main Content Area */}
      <main className="relative z-10 md:mr-[280px] p-6 md:p-12 min-h-screen pb-20 flex flex-col items-center">
        <div className="w-full max-w-[1280px] mx-auto">
        {/* Header */}
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-12">
          <div>
            <h2 className="font-headline-md text-3xl font-bold text-slate-900 mb-2">
              {activeTab === 'videos' ? 'الفيديوهات والأكواد' : 'التنبيهات الأمنية'}
            </h2>
            <p className="font-body-md text-slate-600">
              {activeTab === 'videos' ? 'إدارة محتوى التدريب وتوليد أكواد الوصول الآمنة.' : 'مراقبة ومتابعة محاولات الدخول المشبوهة وحظرها.'}
            </p>
          </div>
          {activeTab === 'videos' && (
            <div className="flex items-center gap-4">
              <button className="flex items-center gap-2 bg-blue-600 text-white px-6 py-3 rounded-lg font-bold text-sm hover:bg-blue-700 transition-all shadow-lg shadow-blue-600/20" onClick={() => setShowAddVideoModal(true)}>
                <span className="material-symbols-outlined">add</span>
                إضافة فيديو جديد
              </button>
            </div>
          )}
        </header>

        {/* Loading Overlay */}
        {isLoading && (
          <div className="fixed inset-0 bg-white/50 backdrop-blur-sm z-50 flex items-center justify-center">
            <span className="material-symbols-outlined animate-spin text-[48px] text-blue-600">refresh</span>
          </div>
        )}

        {/* Content Canvas */}
        <div className="space-y-6">
          {activeTab === 'videos' ? (
            <>
              {videos.length === 0 && !isLoading && (
                <div className="text-center p-12 bg-white rounded-3xl border border-slate-200 text-slate-500">
                  لا توجد فيديوهات حالياً. اضغط على إضافة فيديو جديد للبدء.
                </div>
              )}

              {videos.map((video) => {
                const isExpanded = expandedVideoId === video.id;
                const videoCodes = codes.filter(c => String(c.video_id) === String(video.id));

                return (
                  <div key={video.id} className="bg-white rounded-3xl rounded-tr-xl border border-slate-200 overflow-hidden shadow-sm hover:shadow-md transition-shadow">
                    {/* Video Header */}
                    <div 
                      className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 bg-slate-50/50 cursor-pointer"
                      onClick={() => {
                        const nextId = isExpanded ? null : video.id;
                        setExpandedVideoId(nextId);
                        if (nextId) fetchCodesForVideo(nextId);
                      }}
                    >
                      <div className="flex items-center gap-4">
                        <div className="w-12 h-12 rounded-lg bg-blue-50 flex items-center justify-center border border-blue-100">
                          <span className="material-symbols-outlined text-blue-600">play_circle</span>
                        </div>
                        <div>
                          <h3 className="font-headline-sm text-xl font-bold text-slate-900">{video.title || 'بدون عنوان'}</h3>
                          <p className="font-caption text-xs text-slate-500 mt-1">عدد الأكواد: {videoCodes.length}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="number"
                          min="1"
                          placeholder="1"
                          value={codeCountInputs[video.id] || ''}
                          onChange={(e) => setCodeCountInputs((prev) => ({ ...prev, [video.id]: e.target.value }))}
                          className="w-20 text-center border border-slate-200 rounded-lg py-2 text-sm font-bold text-slate-700 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 bg-white"
                        />
                        <button 
                          onClick={() => handleGenerateCodes(video.id)}
                          className="px-4 py-2 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 font-bold text-sm transition-colors flex items-center gap-2"
                        >
                          <span className="material-symbols-outlined text-sm">qr_code</span>
                          توليد أكواد
                        </button>
                        <button 
                          onClick={() => handleDeleteVideo(video.id)}
                          className="px-3 py-2 rounded-lg bg-red-50 text-red-600 border border-red-200 hover:bg-red-100 font-bold text-sm transition-colors flex items-center gap-1"
                          title="حذف الفيديو"
                        >
                          <span className="material-symbols-outlined text-sm">delete</span>
                          حذف
                        </button>
                        <button className="p-2 text-slate-400 hover:text-slate-600 transition-colors">
                          <span className="material-symbols-outlined">{isExpanded ? 'expand_less' : 'expand_more'}</span>
                        </button>
                      </div>
                    </div>

                    {/* Expanded Content (Table) */}
                    {isExpanded && (
                      <div className="p-0 overflow-x-auto">
                        <table className="w-full text-right border-collapse">
                          <thead>
                            <tr className="border-b border-slate-100 bg-slate-50/80">
                              <th className="p-4 text-sm font-bold text-slate-600">الكود</th>
                              <th className="p-4 text-sm font-bold text-slate-600">الحالة</th>
                              <th className="p-4 text-sm font-bold text-slate-600">اسم المتدرب</th>
                              <th className="p-4 text-sm font-bold text-slate-600">رقم الهاتف</th>
                              <th className="p-4 text-sm font-bold text-slate-600">الجهاز / IP</th>
                              <th className="p-4 text-sm font-bold text-slate-600">وقت الاستخدام</th>
                              <th className="p-4 text-sm font-bold text-slate-600 text-center">إجراء</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {videoCodes.length === 0 ? (
                              <tr>
                                <td colSpan={6} className="p-8 text-center text-slate-500">لا توجد أكواد مولدة لهذا الفيديو</td>
                              </tr>
                            ) : (
                              videoCodes.map((code) => {
                                const isUsed = code.status === 'used';
                                const isPending = code.status === 'pending_pin';
                                const isNew = code.status === 'new';
                                const trainee = (code.status === 'new') ? null : (code.trainees && code.trainees.length > 0 ? code.trainees[0] : null);

                                return (
                                  <tr key={code.id} className={`transition-colors hover:bg-slate-50 ${isUsed ? 'bg-red-50/20' : isPending ? 'bg-orange-50/20' : ''}`}>
                                    <td className="p-4 font-mono font-bold text-slate-800">{code.code}</td>
                                    <td className="p-4">
                                      <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold border ${
                                        isUsed ? 'bg-red-100 text-red-700 border-red-200' :
                                        isPending ? 'bg-orange-100 text-orange-700 border-orange-200' :
                                        'bg-emerald-100 text-emerald-700 border-emerald-200'
                                      }`}>
                                        {isUsed ? 'مستخدم' : isPending ? 'ينتظر التفعيل' : 'جديد'}
                                      </span>
                                    </td>
                                    <td className="p-4 text-slate-800">{trainee ? trainee.name : '-'}</td>
                                    <td className="p-4">
                                      {trainee ? (
                                        <div className="flex items-center gap-2">
                                          <span className="text-slate-600 dir-ltr">{trainee.phone}</span>
                                          <a 
                                            href={`https://wa.me/${trainee.phone.replace(/[^0-9]/g, '')}`} 
                                            target="_blank" 
                                            rel="noopener noreferrer"
                                            className="text-emerald-600 hover:text-emerald-700 transition-colors flex items-center justify-center bg-emerald-100 rounded-full w-8 h-8"
                                            title="مراسلة عبر واتساب"
                                          >
                                            <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"></path></svg>
                                          </a>
                                        </div>
                                      ) : '-'}
                                    </td>
                                    <td className="p-4 text-slate-500 text-xs">
                                      {trainee ? (
                                        <div className="flex flex-col">
                                          <span>{trainee.device_info?.substring(0, 25) || 'Unknown'}...</span>
                                          <span className="font-mono mt-1">{trainee.ip_address || '0.0.0.0'}</span>
                                        </div>
                                      ) : '-'}
                                    </td>
                                    
                                    {/* خلية وقت الاستخدام الجديدة */}
                                    <td className="p-4 text-slate-600 text-sm font-mono" dir="ltr">
                                      {trainee && trainee.used_at ? new Date(trainee.used_at).toLocaleString('ar-EG') : '-'}
                                    </td>

                                    <td className="p-4 text-center">
                                      <div className="flex items-center justify-center gap-2">
                                        {(isUsed || isPending) && (
                                          <div className="flex items-center gap-1">
                                            {code.pin_code ? (
                                              <div className="flex items-center gap-1 bg-blue-50 border border-blue-200 rounded p-1">
                                                <span className="px-2 font-bold text-blue-700 text-xs">
                                                  رمز التأكيد: {code.pin_code}
                                                </span>
                                                <button
                                                  onClick={() => handleAllowReentry(code.code, code.id)}
                                                  className="bg-white p-1 rounded border border-blue-100 text-blue-600 hover:bg-blue-100 transition-colors"
                                                  title="إعادة توليد رمز جديد"
                                                >
                                                  <span className="material-symbols-outlined text-xs">refresh</span>
                                                </button>
                                              </div>
                                            ) : (
                                              <button 
                                                onClick={() => handleAllowReentry(code.code, code.id)}
                                                className="px-3 py-1.5 rounded bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-bold text-xs transition-colors whitespace-nowrap shadow-sm"
                                              >
                                                سماح بالدخول مرة أخرى
                                              </button>
                                            )}
                                          </div>
                                        )}
                                        <button 
                                          onClick={() => handleDeleteCode(code.id)}
                                          className="p-1.5 rounded bg-red-50 hover:bg-red-100 border border-red-200 text-red-600 transition-colors"
                                          title="حذف الكود"
                                        >
                                          <span className="material-symbols-outlined text-sm">delete</span>
                                        </button>
                                      </div>
                                    </td>
                                  </tr>
                                );
                              })
                            )}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                );
              })}
            </>
          ) : (
            <div className="space-y-6 w-full">
              {/* Blocked IPs Table */}
              <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-sm">
                <div className="p-6 border-b border-slate-100 bg-slate-50/50">
                  <h3 className="font-headline-sm text-xl font-bold text-slate-900">سجل التنبيهات الأمنية</h3>
                  <p className="font-caption text-xs text-slate-500 mt-1">عناوين IP التي تم حظرها بسبب محاولات متكررة.</p>
                </div>
                <div className="p-0 overflow-x-auto">
                  <table className="w-full text-right border-collapse">
                    <thead>
                      <tr className="border-b border-slate-100 bg-slate-50/80">
                        <th className="p-4 text-sm font-bold text-slate-600">IP Address</th>
                        <th className="p-4 text-sm font-bold text-slate-600">عدد المحاولات</th>
                        <th className="p-4 text-sm font-bold text-slate-600">تاريخ آخر محاولة</th>
                        <th className="p-4 text-sm font-bold text-slate-600 text-center">إجراء</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {alerts.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="p-8 text-center text-slate-500">لا توجد تنبيهات أمنية حالياً</td>
                        </tr>
                      ) : (
                        alerts.map((alert) => (
                          <tr key={alert.id || alert.ip_address} className="transition-colors hover:bg-slate-50">
                            <td className="p-4 font-mono text-slate-800">{alert.ip_address}</td>
                            <td className="p-4 text-slate-800">
                              <span className="bg-red-100 text-red-700 px-2.5 py-1 rounded-full text-xs font-bold border border-red-200">
                                {alert.attempt_count}
                              </span>
                            </td>
                            <td className="p-4 text-slate-500 text-sm">
                              {alert.last_attempt_at ? new Date(alert.last_attempt_at).toLocaleString('ar-EG') : '-'}
                            </td>
                            <td className="p-4 text-center">
                              <button 
                                onClick={() => handleUnblock(alert.ip_address)}
                                className="px-3 py-1.5 rounded bg-red-50 hover:bg-red-100 border border-red-200 text-red-600 font-bold text-xs transition-colors shadow-sm"
                              >
                                فك الحظر
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Access Logs Table */}
              <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-sm">
                <div className="p-6 border-b border-slate-100 bg-slate-50/50">
                  <h3 className="font-headline-sm text-xl font-bold text-slate-900">سجل الدخول الناجح (Access Logs)</h3>
                  <p className="font-caption text-xs text-slate-500 mt-1">سجل بجميع عمليات الدخول الناجحة للفيديوهات مع الوقت وعنوان IP.</p>
                </div>
                <div className="p-0 overflow-x-auto">
                  <table className="w-full text-right border-collapse">
                    <thead>
                      <tr className="border-b border-slate-100 bg-slate-50/80">
                        <th className="p-4 text-sm font-bold text-slate-600">نوع الحدث</th>
                        <th className="p-4 text-sm font-bold text-slate-600">IP Address</th>
                        <th className="p-4 text-sm font-bold text-slate-600">التفاصيل</th>
                        <th className="p-4 text-sm font-bold text-slate-600">الوقت والتاريخ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {accessLogs.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="p-8 text-center text-slate-500">لا توجد سجلات دخول حالياً</td>
                        </tr>
                      ) : (
                        accessLogs.map((log) => (
                          <tr key={log.id} className="transition-colors hover:bg-slate-50">
                            <td className="p-4 text-slate-800">
                              <span className="bg-emerald-100 text-emerald-700 px-2.5 py-1 rounded-full text-xs font-bold border border-emerald-200">
                                {log.event_type}
                              </span>
                            </td>
                            <td className="p-4 font-mono text-slate-800">{log.ip_address}</td>
                            <td className="p-4 text-slate-600 text-sm font-mono">{log.details || '-'}</td>
                            <td className="p-4 text-slate-500 text-sm text-left" dir="ltr">
                              {log.timestamp ? new Date(log.timestamp).toLocaleString('ar-EG') : '-'}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
        </div>
      </main>

      {/* Add Video Modal */}
      {showAddVideoModal && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-8 w-full max-w-[700px] mx-auto shadow-2xl border border-slate-100" dir="rtl">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-xl font-bold text-slate-900">إضافة فيديو جديد</h3>
              <button onClick={() => setShowAddVideoModal(false)} className="text-slate-400 hover:text-slate-600">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1">عنوان الفيديو</label>
                <input 
                  type="text" 
                  value={newVideoTitle}
                  onChange={(e) => setNewVideoTitle(e.target.value)}
                  className="w-full border border-slate-200 rounded-lg p-3 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                  placeholder="مثال: مقدمة في الأمن السيبراني"
                />
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1">رابط Bunny.net (Iframe URL)</label>
                <input 
                  type="text" 
                  value={newVideoUrl}
                  onChange={(e) => setNewVideoUrl(e.target.value)}
                  className="w-full border border-slate-200 rounded-lg p-3 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 dir-ltr text-left"
                  placeholder="https://iframe.mediadelivery.net/embed/..."
                  dir="ltr"
                />
              </div>
              
              <div className="flex gap-3 pt-4">
                <button 
                  onClick={handleAddVideo}
                  className="flex-1 bg-blue-600 text-white rounded-lg py-3 font-bold hover:bg-blue-700 transition-colors"
                >
                  إضافة وحفظ
                </button>
                <button 
                  onClick={() => setShowAddVideoModal(false)}
                  className="flex-1 bg-slate-100 text-slate-700 rounded-lg py-3 font-bold hover:bg-slate-200 transition-colors"
                >
                  إلغاء
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
