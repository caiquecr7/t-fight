// Roteamento principal do T-Fight TFT 3D:
// "/" abre a Tela Inicial Hextech (Criar Sala Online, Entrar por Convite ou Jogar Offline contra Bots);
// "/s/CÓDIGO" abre a Sala de Espera Online; "/bots" entra direto no TFT Offline.

import { useEffect, useState } from 'react';
import { navigate, useRoute } from './online/route';
import { DEFAULT_TFT_MATCH_CONFIG, TftHomeScreen, type TftMatchConfig } from './tft/TftLobby';
import { TftScreen } from './tft/TftScreen';
import { SkinGallery } from './tft/SkinGallery';
import { hydrateSkinsFromServer } from './tft/chibi';
import { ListPlayersPage } from './ui/ListPlayersPage';
import { RoomPage } from './ui/online/RoomPage';
import { AdminPage } from './ui/sugestoes/AdminPage';
import { SugerirPage } from './ui/sugestoes/SugerirPage';

export function Root() {
  const { route, state } = useRoute();
  const [offlineMatch, setOfflineMatch] = useState<{ key: number; cfg: TftMatchConfig } | null>(null);

  useEffect(() => {
    void hydrateSkinsFromServer();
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
