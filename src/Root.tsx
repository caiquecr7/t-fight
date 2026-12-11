// Escolhe a tela pela rota: "/" abre direto a nova Arena 3D T-Fight TFT (Fase 1); "/bots" mantém o protótipo clássico.

import { App } from './App';
import { useRoute } from './online/route';
import { TftScreen } from './tft/TftScreen';
import { BalancePage } from './ui/BalancePage';
import { ListPlayersPage } from './ui/ListPlayersPage';
import { Home } from './ui/online/Home';
import { RoomPage } from './ui/online/RoomPage';
import { AdminPage } from './ui/sugestoes/AdminPage';
import { SugerirPage } from './ui/sugestoes/SugerirPage';

export function Root() {
  const { route } = useRoute();
  switch (route.name) {
    case 'bots':
      return <App />;
    case 'balance':
      return <BalancePage />;
    case 'list-players':
      return <ListPlayersPage />;
    case 'sugerir':
      return <SugerirPage />;
    case 'admin':
      return <AdminPage />;
    case 'sala':
      return <RoomPage key={route.code} code={route.code} />;
    case 'sala-invalida':
      return <Home ficar codigoInvalido={route.text} />;
    default:
      return <TftScreen />;
  }
}
