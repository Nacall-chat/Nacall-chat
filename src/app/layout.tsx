import type { Metadata, Viewport } from 'next';
// Ordem da cascata (não reordene): globals.css primeiro, jacall.css sobrescreve os tokens dele
// e theme-fixes.css vem por último. Os estilos ficam em src/styles.
import '@/styles/globals.css';
import '@livekit/components-styles';
import '@fontsource-variable/nunito';
import '@/styles/jacall.css';
import '@/styles/chat-media.css';
import '@/styles/mic-modal.css';
import '@/styles/mobile-nav.css';
import '@/styles/voice-bar.css';
import '@/styles/chat-bubbles.css';
import '@/styles/notifications.css';
import '@/styles/call-stage.css';
import '@/styles/presence.css';
import '@/styles/social.css';
import '@/styles/server-menu.css';
import '@/styles/mobile-drawer.css';
import '@/styles/profile-settings.css';
import '@/styles/profile-sheet.css';
import '@/styles/landing-download.css';
import '@/styles/rail-popover.css';
import '@/styles/social-login.css';
import '@/styles/theme-fixes.css';
import { PreferencesProvider } from '@/components/shell/preferences';
import { MicGateProvider } from '@/components/call/mic-gate';
export const metadata: Metadata = { manifest:'/manifest.webmanifest', applicationName:'NACALL', appleWebApp:{capable:true,title:'NACALL',statusBarStyle:'black-translucent'}, title: 'NACALL · A call é sua. A resenha é nossa.', description: 'Junta o squad, abre o mic e vem pra resenha com o mascote JACALL. Voz, vídeo, comunidades e música para sua galera.', icons: { icon:[{url:'/brand/jacall-avatar.webp?v=3',type:'image/webp'}], shortcut:'/brand/jacall-avatar.webp?v=3',apple:'/brand/jacall-avatar.webp?v=3' } };
// No Chrome do Android o teclado virtual passa a redimensionar a página (como no iOS): o campo de mensagem e os de login ficam acima do teclado.
export const viewport: Viewport = { width: 'device-width', initialScale: 1, interactiveWidget: 'resizes-content' };
export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="pt-BR" suppressHydrationWarning><body><PreferencesProvider><MicGateProvider>{children}</MicGateProvider></PreferencesProvider></body></html>;
}

