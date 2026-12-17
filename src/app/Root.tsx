// Roteamento principal do T-Fight TFT 3D:
// "/" abre a Tela Inicial Hextech (Criar Sala Online, Entrar por Convite ou Jogar Offline contra Bots);
// "/s/CÓDIGO" abre a Sala de Espera Online; "/bots" entra direto no TFT Offline.

import { lazy, Suspense, useEffect, useState } from 'react';
import { navigate, useRoute } from './route';
import { DEFAULT_TFT_MATCH_CONFIG, TftHomeScreen, type TftMatchConfig } from '../features/tft/screens/TftLobby';

// Cada tela pesada (3D, partida, painéis) só é baixada quando alguém entra nela; a inicial abre leve.
const TftScreen = lazy(() => import('../features/tft/screens/TftScreen').then((m) => ({ default: m.TftScreen })));
const RoomPage = lazy(() => import('../features/room/ui/RoomPage').then((m) => ({ default: m.RoomPage })));
const SkillVitrine = lazy(() => import('../features/tft/screens/SkillVitrine').then((m) => ({ default: m.SkillVitrine })));
const SkinGallery = lazy(() => import('../features/tft/skins/SkinGallery').then((m) => ({ default: m.SkinGallery })));
const ListPlayersPage = lazy(() => import('../features/characters/ListPlayersPage').then((m) => ({ default: m.ListPlayersPage })));
const AdminPage = lazy(() => import('../features/suggestions/AdminPage').then((m) => ({ default: m.AdminPage })));
const SugerirPage = lazy(() => import('../features/suggestions/SugerirPage').then((m) => ({ default: m.SugerirPage })));

export function Root() {
  return (
    <Suspense fallback={<div style={{ display: 'grid', placeItems: 'center', minHeight: '100vh' }}>Carregando…</div>}>
      <Rotas />
    </Suspense>
  );
}

function Rotas() {
  const { route, state } = useRoute();
  const [offlineMatch, setOfflineMatch] = useState<{ key: number; cfg: TftMatchConfig } | null>(null);

  useEffect(() => {
    void import('../features/tft/render/chibi').then((m) => m.hydrateSkinsFromServer());
  }, []);

  switch (route.name) {
    case 'bots':
      return (
        <TftScreen
          config={DEFAULT_TFT_MATCH_CONFIG}
          onBackHome={() => navigate('/', { state: { ficar: true } })}
        />
      );
    case 'list-players':
      return <ListPlayersPage />;
    case 'skins':
      return <SkinGallery />;
    case 'vitrine':
      return <SkillVitrine />;
    case 'sugerir':
      return <SugerirPage />;
    case 'admin':
      return <AdminPage />;
    case 'sala':
      return <RoomPage key={route.code} code={route.code} />;
    case 'sala-invalida':
      return (
        <TftHomeScreen
          ficar
          codigoInvalido={route.text}
          onStartOffline={(cfg) => {
            setOfflineMatch({ key: Date.now(), cfg });
            navigate('/', { replace: true });
          }}
        />
      );
    default:
      if (offlineMatch) {
        return (
          <TftScreen
            key={offlineMatch.key}
            config={offlineMatch.cfg}
            onBackHome={() => setOfflineMatch(null)}
          />
        );
      }
      return (
        <TftHomeScreen
          ficar={Boolean(state?.ficar)}
          onStartOffline={(cfg) => setOfflineMatch({ key: Date.now(), cfg })}
        />
      );
  }
}
