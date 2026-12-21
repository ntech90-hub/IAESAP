import { useState, useEffect } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { api } from './services/api';
import { RegistrationView } from './components/RegistrationView';
import { ChatView } from './components/ChatView';
import { AdminView } from './components/AdminView';
import type { ConversationItem, UserProfile } from './types';

const queryClient = new QueryClient();

type ViewMode = 'register' | 'chat' | 'admin';

function AppShell() {
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('cd_theme') === 'dark';
    } catch {
      return false;
    }
  });
  const [view, setView] = useState<ViewMode>('register');
  const [user, setUser] = useState<UserProfile | null>(null);
  const [initialConversationId, setInitialConversationId] = useState<string | undefined>();
  const [initialPrompt, setInitialPrompt] = useState<string | undefined>();
  const [reusedNotice, setReusedNotice] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      localStorage.setItem('cd_theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignorar si localStorage no está disponible
    }
  }, [darkMode]);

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

  if (checkingSession) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500 dark:bg-slate-950 dark:text-slate-400">
        Cargando aplicación...
      </div>
    );
  }

  if (view === 'admin') {
    return (
      <AdminView
        darkMode={darkMode}
        onToggleTheme={() => setDarkMode((d) => !d)}
        onBack={() => setView(user ? 'chat' : 'register')}
      />
    );
  }

  if (view === 'chat' && user) {
    return (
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
    );
  }

  return (
    <RegistrationView
      darkMode={darkMode}
      onToggleTheme={() => setDarkMode((d) => !d)}
      onSuccess={handleRegistered}
      onOpenAdmin={() => setView('admin')}
    />
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AppShell />
    </QueryClientProvider>
  );
}
