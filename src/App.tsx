import { useState, useEffect } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { api } from './services/api';
import { secureLocalStorage } from './services/secureStorage';
import { RegistrationView } from './components/RegistrationView';
import { ChatView } from './components/ChatView';
import { AdminView } from './components/AdminView';
import { OfflineIndicator } from './components/ui/OfflineIndicator';
import type { ConversationItem, UserProfile } from './types';

const queryClient = new QueryClient();

type ViewMode = 'register' | 'chat' | 'admin';

function AppShell() {
  const [darkMode, setDarkMode] = useState<boolean>(false);
  const [themeLoaded, setThemeLoaded] = useState<boolean>(false);
  const [view, setView] = useState<ViewMode>('register');
  const [user, setUser] = useState<UserProfile | null>(null);
  const [initialConversationId, setInitialConversationId] = useState<string | undefined>();
  const [initialPrompt, setInitialPrompt] = useState<string | undefined>();
  const [reusedNotice, setReusedNotice] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);

  useEffect(() => {
    let active = true;
    secureLocalStorage
      .getItem('cd_theme')
      .then((value) => {
        if (active && value === 'dark') setDarkMode(true);
      })
      .finally(() => {
        if (active) setThemeLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    if (!themeLoaded) return;
    void secureLocalStorage.setItem('cd_theme', darkMode ? 'dark' : 'light');
  }, [darkMode, themeLoaded]);

  useEffect(() => {
    api
      .getCurrentUser()
      .then((res) => {
        setUser(res.user);
        setView('chat');
      })
      .catch(() => {
        setUser(null);
        setView('register');
      })
      .finally(() => setCheckingSession(false));
  }, []);

  const handleRegistered = (
    profile: UserProfile,
    conversation: ConversationItem,
    reused: boolean,
    preparedPrompt?: string,
  ) => {
    setUser(profile);
    setInitialConversationId(conversation.id);
    setInitialPrompt(preparedPrompt?.trim() || undefined);
    setReusedNotice(reused);
    setView('chat');
  };

  const handleLogout = async () => {
    await api.logoutUser();
    setUser(null);
    setInitialConversationId(undefined);
    setInitialPrompt(undefined);
    setReusedNotice(false);
    setView('register');
  };

  const content = checkingSession ? (
    <div className="flex min-h-dvh items-center justify-center bg-[#F5F7FA] text-sm text-slate-500 dark:bg-[#0A1628] dark:text-slate-400">
      Cargando aplicación...
    </div>
  ) : view === 'admin' ? (
    <AdminView
      darkMode={darkMode}
      onToggleTheme={() => setDarkMode((d) => !d)}
      onBack={() => setView(user ? 'chat' : 'register')}
    />
  ) : view === 'chat' && user ? (
    <ChatView
      user={user}
      initialConversationId={initialConversationId}
      initialPrompt={initialPrompt}
      reusedNotice={reusedNotice}
      darkMode={darkMode}
      onToggleTheme={() => setDarkMode((d) => !d)}
      onLogout={handleLogout}
      onOpenAdmin={() => setView('admin')}
    />
  ) : (
    <RegistrationView
      darkMode={darkMode}
      onToggleTheme={() => setDarkMode((d) => !d)}
      onSuccess={handleRegistered}
      onOpenAdmin={() => setView('admin')}
    />
  );

  return (
    <>
      {content}
      <OfflineIndicator />
    </>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AppShell />
    </QueryClientProvider>
  );
}
