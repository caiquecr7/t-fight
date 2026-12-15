// Banco semântico compacto do minigame Contexto (PT-BR) — 100% determinístico, ZERO chamadas de IA/API.
// 48 palavras secretas curadas + grafo semântico de ~2.000 palavras comuns em 18 eixos temáticos.
// Peso minificado: ~35 KB (roda em < 0.1ms por chute tanto no navegador quanto no Cloudflare Worker).

export type SemanticAxis =
  | 'comida'
  | 'bebida'
  | 'animal'
  | 'natureza'
  | 'clima'
  | 'casa'
  | 'tec'
  | 'transporte'
  | 'esporte'
  | 'arte'
  | 'trabalho'
  | 'corpo'
  | 'roupa'
  | 'lugar'
  | 'dinheiro'
  | 'fantasia'
  | 'social'
  | 'tempo';

export const SEMANTIC_AXES: readonly SemanticAxis[] = [
  'comida',
  'bebida',
  'animal',
  'natureza',
  'clima',
  'casa',
  'tec',
  'transporte',
  'esporte',
  'arte',
  'trabalho',
  'corpo',
  'roupa',
  'lugar',
  'dinheiro',
  'fantasia',
  'social',
  'tempo',
];

export type AxisWeights = Partial<Record<SemanticAxis, number>>;

export interface ContextoPuzzleDef {
  id: string;
  /** Forma bonita exibida na revelação (com acento). */
  word: string;
  /** Radical opcional para aproximar derivados (ex.: cafe -> cafezinho, cafeteria). */
  stem?: string;
  /** Perfil semântico nos 18 eixos (0..10). */
  vec: AxisWeights;
  /** Palavras MUITO próximas (#2 .. #32), ordenadas da mais perto para a menos perto. */
  close: readonly string[];
  /** Palavras próximas (#35 .. #170), ordenadas da mais perto para a menos perto. */
  near: readonly string[];
}

export const CONTEXTO_PUZZLES: readonly ContextoPuzzleDef[] = [
  {
    id: 'cafe',
    word: 'café',
    stem: 'cafe',
    vec: { bebida: 10, comida: 6, casa: 5, trabalho: 5, natureza: 2, social: 4, tempo: 3 },
    close: [
      'expresso', 'cafeina', 'xicara', 'cappuccino', 'cafeteira', 'grao', 'torrado', 'coador', 'padaria', 'leite',
      'cha', 'acucar', 'bule', 'barista', 'caneca', 'amargo', 'latte', 'mocha', 'aroma', 'quente',
      'manha', 'bebida', 'filtro', 'po', 'pingado', 'capuccino',
    ],
    near: [
      'pao', 'bolo', 'manteiga', 'queijo', 'biscoito', 'lanche', 'cozinha', 'mesa', 'copo', 'colher',
      'agua', 'chocolate', 'achocolatado', 'energia', 'sono', 'acordar', 'escritorio', 'pausa', 'trabalho', 'conversa',
      'suco', 'garrafa', 'termica', 'vapor', 'cheiro', 'sabor', 'desjejum', 'restaurante', 'lanchonete', 'doce',
    ],
  },
  {
    id: 'pizza',
    word: 'pizza',
    stem: 'pizz',
    vec: { comida: 10, social: 6, casa: 4, lugar: 4, dinheiro: 2 },
    close: [
      'pizzaria', 'mussarela', 'calabresa', 'massa', 'forno', 'fatia', 'queijo', 'tomate', 'molho', 'oregano',
      'borda', 'catupiry', 'margherita', 'portuguesa', 'pepperoni', 'entrega', 'delivery', 'caixa', 'italiana', 'italia',
      'azeitona', 'presunto', 'frango', 'assada', 'rodizio', 'pizzaiolo',
    ],
    near: [
      'hamburguer', 'lasanha', 'macarrao', 'esfiha', 'pastel', 'lanche', 'jantar', 'comida', 'salgado', 'alho',
      'cebola', 'bacon', 'pao', 'farinha', 'cozinha', 'restaurante', 'mesa', 'prato', 'guardanapo', 'refrigerante',
      'cerveja', 'amigos', 'festa', 'noite', 'fome', 'sabor', 'quente', 'ketchup', 'azeite', 'manjericao',
    ],
  },
  {
    id: 'futebol',
    word: 'futebol',
    stem: 'futebol',
    vec: { esporte: 10, social: 7, lugar: 4, corpo: 4, dinheiro: 3 },
    close: [
      'bola', 'gol', 'estadio', 'campo', 'jogador', 'time', 'goleiro', 'chute', 'chuteira', 'juiz',
      'arbitro', 'penalti', 'escanteio', 'impedimento', 'campeonato', 'copa', 'selecao', 'torcida', 'torcedor', 'gramado',
      'trave', 'rede', 'tecnico', 'atacante', 'zagueiro', 'meia', 'drible', 'passe',
    ],
    near: [
      'esporte', 'jogo', 'partida', 'vitoria', 'derrota', 'empate', 'trofeu', 'medalha', 'camisa', 'uniforme',
      'cartao', 'falta', 'apito', 'placar', 'final', 'liga', 'clube', 'brasil', 'neymar', 'pele',
      'messi', 'basquete', 'volei', 'tenis', 'corrida', 'atleta', 'treino', 'arquibancada', 'futsal', 'pelada',
    ],
  },
  {
    id: 'praia',
    word: 'praia',
    stem: 'prai',
    vec: { natureza: 10, clima: 8, lugar: 8, social: 6, tempo: 4, roupa: 3 },
    close: [
      'mar', 'areia', 'onda', 'oceano', 'sol', 'litoral', 'costa', 'guarda-sol', 'cadeira', 'biquini',
      'sunga', 'protetor', 'bronzeado', 'calor', 'verao', 'agua', 'salgada', 'concha', 'coqueiro', 'orla',
      'surf', 'prancha', 'quiosque', 'ferias', 'ilha', 'baia',
    ],
    near: [
      'piscina', 'rio', 'lago', 'cachoeira', 'barco', 'navio', 'peixe', 'caranguejo', 'gaivota', 'vento',
      'brisa', 'ceu', 'chinelo', 'toalha', 'oculos', 'chapeu', 'coco', 'sorvete', 'cerveja', 'queijo',
      'viagem', 'turismo', 'hotel', 'fim', 'semana', 'descanso', 'nadar', 'mergulho', 'pesca', 'horizonte',
    ],
  },
  {
    id: 'cachorro',
    word: 'cachorro',
    stem: 'cachorr',
    vec: { animal: 10, casa: 7, social: 7, natureza: 4 },
    close: [
      'cao', 'filhote', 'latido', 'latir', 'coleira', 'racao', 'osso', 'pata', 'focinho', 'rabo',
      'pelo', 'pet', 'animal', 'veterinario', 'canil', 'passeio', 'guia', 'casinha', 'pulga', 'vira-lata',
      'poodle', 'bulldog', 'labrador', 'pastor', 'golden', 'husky',
    ],
    near: [
      'gato', 'lobo', 'raposa', 'bicho', 'estimacao', 'amigo', 'fiel', 'guarda', 'casa', 'quintal',
      'parque', 'banho', 'tosa', 'vacina', 'brinquedo', 'bola', 'carinho', 'dono', 'familia', 'correr',
      'morder', 'cheirar', 'orelha', 'dente', 'mamifero', 'domestico', 'adocao', 'abrigo', 'cao-guia', 'salsicha',
    ],
  },
  {
    id: 'gato',
    word: 'gato',
    stem: 'gat',
    vec: { animal: 10, casa: 8, social: 5, natureza: 4 },
    close: [
      'felino', 'miado', 'miar', 'ronronar', 'gatinho', 'filhote', 'bigode', 'garra', 'pata', 'rabo',
      'pelo', 'areia', 'racao', 'pet', 'animal', 'veterinario', 'arranhador', 'siames', 'persa', 'bichano',
      'tigre', 'leao', 'onca', 'pantera', 'pulo', 'telhado',
    ],
    near: [
      'cachorro', 'rato', 'passaro', 'peixe', 'leite', 'casa', 'sofa', 'cama', 'janela', 'noite',
      'olho', 'orelha', 'focinho', 'carinho', 'dono', 'preguica', 'dormir', 'soneca', 'agil', 'silencio',
      'bicho', 'estimacao', 'mamifero', 'domestico', 'pulga', 'vacina', 'banho', 'novelo', 'la', 'caixa',
    ],
  },
  {
    id: 'carro',
    word: 'carro',
    stem: 'carr',
    vec: { transporte: 10, tec: 5, dinheiro: 5, lugar: 4, trabalho: 3 },
    close: [
      'automovel', 'veiculo', 'volante', 'motor', 'roda', 'pneu', 'farol', 'porta', 'porta-malas', 'capo',
      'gasolina', 'combustivel', 'posto', 'estrada', 'rua', 'transito', 'semaforo', 'motorista', 'dirigir', 'garagem',
      'estacionamento', 'freio', 'acelerador', 'marcha', 'cinto', 'banco', 'retrovisor', 'placa',
    ],
    near: [
      'moto', 'onibus', 'caminhao', 'taxi', 'uber', 'bicicleta', 'trem', 'aviao', 'mecanico', 'oficina',
      'chave', 'buzina', 'velocidade', 'viagem', 'passeio', 'asfalto', 'rodovia', 'ponte', 'pedagio', 'multa',
      'carteira', 'seguro', 'concessionaria', 'corrida', 'ferrari', 'fusca', 'sedan', 'picape', 'oleo', 'bateria',
    ],
  },
  {
    id: 'aviao',
    word: 'avião',
    stem: 'avia',
    vec: { transporte: 10, tec: 7, lugar: 6, clima: 4, tempo: 4, dinheiro: 5 },
    close: [
      'voo', 'voar', 'aeroporto', 'piloto', 'asa', 'turbina', 'decolagem', 'pouso', 'pista', 'passagem',
      'passageiro', 'comissaria', 'aeromoca', 'cabine', 'nuvem', 'ceu', 'altitude', 'jato', 'aeronave', 'embarque',
      'mala', 'bagagem', 'passaporte', 'viagem', 'boeing', 'helicoptero',
    ],
    near: [
      'turismo', 'exterior', 'pais', 'cidade', 'hotel', 'ferias', 'cinto', 'poltrona', 'janela', 'radar',
      'torre', 'controle', 'combustivel', 'motor', 'velocidade', 'distancia', 'mapa', 'destino', 'escala', 'atraso',
      'trem', 'navio', 'onibus', 'carro', 'foguete', 'passaro', 'vento', 'ar', 'altura', 'fronteira',
    ],
  },
  {
    id: 'celular',
    word: 'celular',
    stem: 'celul',
    vec: { tec: 10, social: 8, trabalho: 6, dinheiro: 5, casa: 4 },
    close: [
      'telefone', 'smartphone', 'tela', 'bateria', 'carregador', 'aplicativo', 'app', 'mensagem', 'ligacao', 'chamada',
      'camera', 'foto', 'internet', 'wifi', 'chip', 'sinal', 'notificacao', 'toque', 'capinha', 'pelicula',
      'iphone', 'android', 'whatsapp', 'fone', 'bluetooth', 'numero',
    ],
    near: [
      'computador', 'notebook', 'tablet', 'televisao', 'relogio', 'teclado', 'audio', 'video', 'selfie', 'rede',
      'social', 'instagram', 'youtube', 'jogo', 'musica', 'alarme', 'despertador', 'gps', 'mapa', 'contato',
      'conversa', 'voz', 'bolso', 'mao', 'tomada', 'cabo', 'usb', 'memoria', 'dados', 'senha',
    ],
  },
  {
    id: 'computador',
    word: 'computador',
    stem: 'comput',
    vec: { tec: 10, trabalho: 8, casa: 5, dinheiro: 4, arte: 3 },
    close: [
      'pc', 'notebook', 'laptop', 'teclado', 'mouse', 'monitor', 'tela', 'processador', 'cpu', 'memoria',
      'ram', 'hd', 'ssd', 'placa', 'software', 'sistema', 'windows', 'linux', 'internet', 'navegador',
      'programa', 'codigo', 'arquivo', 'pasta', 'gabinete', 'informatica',
    ],
    near: [
      'celular', 'tablet', 'videogame', 'jogo', 'site', 'email', 'trabalho', 'escritorio', 'estudo', 'mesa',
      'cadeira', 'cabo', 'energia', 'tomada', 'wifi', 'rede', 'servidor', 'nuvem', 'dados', 'senha',
      'virus', 'impressora', 'fone', 'microfone', 'webcam', 'programador', 'digitar', 'clique', 'icone', 'tela',
    ],
  },
  {
    id: 'violao',
    word: 'violão',
    stem: 'viol',
    vec: { arte: 10, social: 6, casa: 4, tempo: 2 },
    close: [
      'corda', 'guitarra', 'acorde', 'musica', 'instrumento', 'palheta', 'braco', 'traste', 'cifra', 'nota',
      'som', 'melodia', 'ritmo', 'tocar', 'musico', 'cantor', 'banda', 'show', 'madeira', 'acustico',
      'baixo', 'cavaquinho', 'ukulele', 'viola', 'afinar', 'afinador',
    ],
    near: [
      'piano', 'teclado', 'bateria', 'violino', 'flauta', 'saxofone', 'trompete', 'microfone', 'palco', 'cancao',
      'letra', 'voz', 'cantar', 'fogueira', 'roda', 'amigos', 'festa', 'bar', 'seresta', 'sertanejo',
      'rock', 'mpb', 'samba', 'dedo', 'mao', 'ouvido', 'caixa', 'capa', 'estudo', 'aula',
    ],
  },
  {
    id: 'livro',
    word: 'livro',
    stem: 'livr',
    vec: { arte: 9, trabalho: 8, casa: 5, lugar: 4, tempo: 4 },
    close: [
      'pagina', 'leitura', 'ler', 'capitulo', 'capa', 'autor', 'escritor', 'historia', 'romance', 'biblioteca',
      'livraria', 'papel', 'texto', 'palavra', 'frase', 'estante', 'marcador', 'editora', 'literatura', 'conto',
      'poesia', 'enciclopedia', 'dicionario', 'caderno', 'revista', 'jornal',
    ],
    near: [
      'escola', 'estudo', 'aluno', 'professor', 'prova', 'aula', 'conhecimento', 'saber', 'cultura', 'arte',
      'filme', 'serie', 'personagem', 'enredo', 'ficcao', 'biografia', 'hq', 'gibi', 'manga', 'tinta',
      'caneta', 'lapis', 'oculos', 'silencio', 'sofa', 'cama', 'mesa', 'mochila', 'resumo', 'titulo',
    ],
  },
  {
    id: 'escola',
    word: 'escola',
    stem: 'escol',
    vec: { trabalho: 10, lugar: 9, social: 7, tempo: 4, arte: 3 },
    close: [
      'colegio', 'aluno', 'estudante', 'professor', 'professora', 'aula', 'sala', 'quadro', 'lousa', 'giz',
      'prova', 'nota', 'materia', 'caderno', 'livro', 'lapis', 'caneta', 'mochila', 'recreio', 'intervalo',
      'diretor', 'diretoria', 'ensino', 'educacao', 'estudar', 'estudo', 'uniforme', 'merenda',
    ],
    near: [
      'faculdade', 'universidade', 'curso', 'creche', 'turma', 'colega', 'amigo', 'dever', 'tarefa', 'boletim',
      'diploma', 'formatura', 'biblioteca', 'quadra', 'patio', 'cantina', 'carteira', 'mesa', 'cadeira', 'apagador',
      'borracha', 'regua', 'matematica', 'portugues', 'historia', 'geografia', 'ciencia', 'crianca', 'jovem', 'ferias',
    ],
  },
  {
    id: 'hospital',
    word: 'hospital',
    stem: 'hospit',
    vec: { corpo: 10, lugar: 9, trabalho: 7, social: 4, transporte: 2 },
    close: [
      'medico', 'medica', 'doutor', 'enfermeiro', 'enfermeira', 'paciente', 'clinica', 'pronto-socorro', 'emergencia', 'ambulancia',
      'remedio', 'medicamento', 'cirurgia', 'exame', 'consulta', 'internacao', 'leito', 'uti', 'vacina', 'injecao',
      'saude', 'doenca', 'doente', 'curativo', 'receita', 'maca', 'sirene',
    ],
    near: [
      'farmacia', 'posto', 'sangue', 'coracao', 'febre', 'dor', 'machucado', 'fratura', 'gesso', 'raio-x',
      'estetoscopio', 'jaleco', 'mascara', 'luva', 'alcool', 'soro', 'agulha', 'seringa', 'vida', 'morte',
      'tratamento', 'cura', 'recuperacao', 'visita', 'espera', 'fila', 'recepcao', 'dentista', 'psicologo', 'corpo',
    ],
  },
  {
    id: 'chuva',
    word: 'chuva',
    stem: 'chuv',
    vec: { clima: 10, natureza: 9, tempo: 5, casa: 3 },
    close: [
      'gota', 'nuvem', 'tempestade', 'temporal', 'garoa', 'chuvisco', 'guarda-chuva', 'capa', 'agua', 'molhado',
      'trovao', 'relampago', 'raio', 'vento', 'ventania', 'alagamento', 'enchente', 'poca', 'lama', 'ceu',
      'cinza', 'nublado', 'umidade', 'clima', 'previsao', 'chover',
    ],
    near: [
      'sol', 'arco-iris', 'frio', 'neblina', 'neve', 'granizo', 'inverno', 'outono', 'primavera', 'verao',
      'rio', 'mar', 'lago', 'planta', 'arvore', 'terra', 'telhado', 'calha', 'janela', 'vidro',
      'barulho', 'sono', 'cobertor', 'bota', 'transito', 'rua', 'asfalto', 'cheiro', 'natureza', 'estacao',
    ],
  },
  {
    id: 'sol',
    word: 'sol',
    stem: 'solar',
    vec: { clima: 10, natureza: 9, tempo: 7, lugar: 3 },
    close: [
      'estrela', 'calor', 'luz', 'raio', 'brilho', 'dia', 'manha', 'tarde', 'ceu', 'verao',
      'quente', 'solar', 'energia', 'amanhecer', 'entardecer', 'por', 'nascer', 'lua', 'eclipse', 'planeta',
      'terra', 'universo', 'espaco', 'fogo', 'dourado', 'amarelo',
    ],
    near: [
      'praia', 'piscina', 'protetor', 'bronzeado', 'oculos', 'chapeu', 'sombra', 'suor', 'sede', 'agua',
      'chuva', 'nuvem', 'vento', 'clima', 'temperatura', 'grau', 'seca', 'deserto', 'girassol', 'planta',
      'fotossintese', 'vida', 'claro', 'noite', 'horizonte', 'astronomia', 'galaxia', 'sistema', 'orbita', 'queimadura',
    ],
  },
  {
    id: 'fogo',
    word: 'fogo',
    stem: 'fog',
    vec: { natureza: 9, clima: 7, casa: 5, comida: 4, fantasia: 5 },
    close: [
      'chama', 'incendio', 'brasa', 'fumaca', 'cinza', 'queimar', 'queimadura', 'calor', 'quente', 'fogueira',
      'fosforo', 'isqueiro', 'bombeiro', 'fogao', 'forno', 'vela', 'tocha', 'faisca', 'explosao', 'lava',
      'vulcao', 'lenha', 'carvao', 'churrasqueira', 'combustao', 'gas',
    ],
    near: [
      'agua', 'gelo', 'ar', 'vento', 'terra', 'sol', 'luz', 'vermelho', 'laranja', 'amarelo',
      'perigo', 'acidente', 'extintor', 'sirene', 'floresta', 'mata', 'queimada', 'cozinha', 'panela', 'churrasco',
      'assar', 'cozinhar', 'dragao', 'inferno', 'acampamento', 'noite', 'frio', 'aquecer', 'lareira', 'derreter',
    ],
  },
  {
    id: 'agua',
    word: 'água',
    stem: 'agu',
    vec: { bebida: 10, natureza: 10, clima: 6, corpo: 6, casa: 5 },
    close: [
      'liquido', 'sede', 'beber', 'copo', 'garrafa', 'torneira', 'rio', 'mar', 'oceano', 'lago',
      'chuva', 'gota', 'gelo', 'vapor', 'fonte', 'poco', 'nascente', 'cachoeira', 'piscina', 'banho',
      'chuveiro', 'hidratacao', 'mineral', 'potavel', 'filtro', 'bebedouro',
    ],
    near: [
      'suco', 'cha', 'cafe', 'leite', 'refrigerante', 'cerveja', 'bebida', 'molhado', 'umido', 'nadar',
      'mergulho', 'peixe', 'barco', 'navio', 'praia', 'onda', 'enchente', 'cano', 'caixa', 'pia',
      'lavar', 'limpar', 'sabao', 'planta', 'vida', 'corpo', 'suor', 'lagrima', 'sal', 'azul',
    ],
  },
  {
    id: 'floresta',
    word: 'floresta',
    stem: 'florest',
    vec: { natureza: 10, animal: 7, lugar: 8, clima: 5 },
    close: [
      'mata', 'selva', 'bosque', 'arvore', 'folha', 'tronco', 'galho', 'raiz', 'planta', 'verde',
      'amazonia', 'natureza', 'fauna', 'flora', 'animal', 'passaro', 'macaco', 'onca', 'cobra', 'inseto',
      'trilha', 'rio', 'cachoeira', 'sombra', 'oxigenio', 'madeira',
    ],
    near: [
      'parque', 'campo', 'fazenda', 'sitio', 'montanha', 'serra', 'terra', 'solo', 'grama', 'flor',
      'fruto', 'semente', 'chuva', 'umidade', 'neblina', 'vento', 'acampamento', 'barraca', 'fogueira', 'aventura',
      'desmatamento', 'queimada', 'ecologia', 'meio', 'ambiente', 'preservacao', 'silencio', 'ar', 'puro', 'selvagem',
    ],
  },
  {
    id: 'montanha',
    word: 'montanha',
    stem: 'montanh',
    vec: { natureza: 10, lugar: 9, clima: 6, esporte: 4 },
    close: [
      'morro', 'serra', 'pico', 'cume', 'monte', 'cordilheira', 'colina', 'vale', 'penhasco', 'rocha',
      'pedra', 'altura', 'altitude', 'escalada', 'escalar', 'trilha', 'alpinismo', 'everest', 'andes', 'alpes',
      'neve', 'frio', 'nuvem', 'paisagem', 'vista', 'vulcao',
    ],
    near: [
      'floresta', 'rio', 'cachoeira', 'lago', 'caverna', 'gruta', 'terra', 'natureza', 'ceu', 'vento',
      'neblina', 'viagem', 'aventura', 'acampamento', 'barraca', 'mochila', 'bota', 'corda', 'ar', 'horizonte',
      'chale', 'campo', 'fazenda', 'estrada', 'curva', 'subida', 'descida', 'esqui', 'gelo', 'geleira',
    ],
  },
  {
    id: 'churrasco',
    word: 'churrasco',
    stem: 'churras',
    vec: { comida: 10, social: 9, casa: 5, bebida: 5, tempo: 3 },
    close: [
      'carne', 'picanha', 'linguica', 'costela', 'maminha', 'fraldinha', 'alcatra', 'cupim', 'coracao', 'frango',
      'churrasqueira', 'brasa', 'carvao', 'espeto', 'grelha', 'churrasqueiro', 'sal', 'grosso', 'farofa', 'vinagrete',
      'pao', 'alho', 'queijo', 'coalho', 'faca', 'tabua', 'fumaca',
    ],
    near: [
      'cerveja', 'refrigerante', 'gelo', 'cooler', 'festa', 'domingo', 'familia', 'amigos', 'almoco', 'quintal',
      'varanda', 'piscina', 'musica', 'pagode', 'sertanejo', 'fogo', 'fome', 'comida', 'arroz', 'maionese',
      'salada', 'mandioca', 'limao', 'prato', 'garfo', 'rodizio', 'churrascaria', 'boi', 'porco', 'acougue',
    ],
  },
  {
    id: 'cerveja',
    word: 'cerveja',
    stem: 'cervej',
    vec: { bebida: 10, social: 9, comida: 4, lugar: 4, dinheiro: 3 },
    close: [
      'chopp', 'chope', 'gelada', 'lata', 'garrafa', 'copo', 'caneca', 'espuma', 'bar', 'boteco',
      'bebida', 'alcool', 'cevada', 'malte', 'lupulo', 'pilsen', 'ipa', 'artesanal', 'cervejaria', 'abridor',
      'balde', 'gelo', 'cooler', 'brinde', 'ressaca', 'bebado',
    ],
    near: [
      'vinho', 'cachaca', 'vodka', 'whisky', 'gin', 'drink', 'caipirinha', 'refrigerante', 'agua', 'churrasco',
      'petisco', 'amendoim', 'batata', 'frita', 'porcao', 'festa', 'balada', 'show', 'amigos', 'conversa',
      'sexta', 'sabado', 'domingo', 'noite', 'futebol', 'praia', 'mesa', 'garcom', 'conta', 'amargo',
    ],
  },
  {
    id: 'sorvete',
    word: 'sorvete',
    stem: 'sorvet',
    vec: { comida: 10, clima: 6, social: 4, casa: 3 },
    close: [
      'picole', 'casquinha', 'gelato', 'acai', 'milkshake', 'sorveteria', 'gelado', 'frio', 'gelo', 'bola',
      'sabor', 'chocolate', 'morango', 'baunilha', 'creme', 'flocos', 'limao', 'calda', 'cobertura', 'granulado',
      'chantilly', 'pote', 'colher', 'freezer', 'congelador', 'derreter',
    ],
    near: [
      'sobremesa', 'doce', 'bolo', 'pudim', 'torta', 'brigadeiro', 'bala', 'chiclete', 'leite', 'acucar',
      'fruta', 'verao', 'calor', 'sol', 'praia', 'passeio', 'crianca', 'shopping', 'lanche', 'tarde',
      'comida', 'gostoso', 'refrescante', 'cremoso', 'copo', 'palito', 'suco', 'vitamina', 'iogurte', 'mousse',
    ],
  },
  {
    id: 'chocolate',
    word: 'chocolate',
    stem: 'chocolat',
    vec: { comida: 10, bebida: 4, social: 4, casa: 3 },
    close: [
      'cacau', 'barra', 'bombom', 'trufa', 'brigadeiro', 'doce', 'acucar', 'leite', 'amargo', 'branco',
      'ao-leite', 'achocolatado', 'nescau', 'toddy', 'ovo', 'pascoa', 'nutella', 'cacau-show', 'brownie', 'bolo',
      'mousse', 'calda', 'ganache', 'fondue', 'sobremesa', 'recheio',
    ],
    near: [
      'sorvete', 'biscoito', 'bolacha', 'cookie', 'torta', 'pudim', 'bala', 'caramelo', 'avela', 'amendoim',
      'morango', 'cafe', 'cappuccino', 'quente', 'frio', 'presente', 'caixa', 'confeitaria', 'padaria', 'fome',
      'comida', 'gostoso', 'derreter', 'cozinha', 'receita', 'manteiga', 'creme', 'paçoca', 'churros', 'waffle',
    ],
  },
  {
    id: 'pao',
    word: 'pão',
    stem: 'padar',
    vec: { comida: 10, casa: 6, dinheiro: 2, lugar: 3 },
    close: [
      'padaria', 'padeiro', 'farinha', 'trigo', 'massa', 'fermento', 'forno', 'frances', 'forma', 'brioche',
      'bisnaguinha', 'torrada', 'sanduiche', 'misto', 'bauru', 'manteiga', 'requeijao', 'queijo', 'presunto', 'casca',
      'miolo', 'fatia', 'faca', 'quentinho', 'crocante', 'baguete',
    ],
    near: [
      'cafe', 'leite', 'manha', 'lanche', 'bolo', 'biscoito', 'bolacha', 'rosca', 'sonho', 'croissant',
      'salgado', 'coxinha', 'pastel', 'pizza', 'hamburguer', 'cachorro-quente', 'comida', 'cozinha', 'mesa', 'prato',
      'sal', 'agua', 'ovo', 'assar', 'fome', 'mercado', 'saco', 'papel', 'alimento', 'cesta',
    ],
  },
  {
    id: 'banana',
    word: 'banana',
    stem: 'banan',
    vec: { comida: 10, natureza: 7, animal: 3, corpo: 3 },
    close: [
      'fruta', 'casca', 'cacho', 'bananeira', 'amarela', 'amarelo', 'potassio', 'macaco', 'vitamina', 'doce',
      'nanica', 'prata', 'maca', 'terra', 'ouro', 'feira', 'hortifruti', 'pomar', 'tropical', 'madura',
      'verde', 'bananada', 'torta', 'aveia', 'mel', 'canela',
    ],
    near: [
      'maca', 'laranja', 'uva', 'morango', 'manga', 'abacaxi', 'melancia', 'mamao', 'pera', 'limao',
      'abacate', 'coco', 'salada', 'suco', 'leite', 'acai', 'lanche', 'manha', 'comida', 'saudavel',
      'dieta', 'treino', 'academia', 'energia', 'caimbra', 'planta', 'arvore', 'folha', 'mercado', 'cozinha',
    ],
  },
  {
    id: 'cama',
    word: 'cama',
    stem: 'cam',
    vec: { casa: 10, tempo: 6, corpo: 6 },
    close: [
      'colchao', 'travesseiro', 'lencol', 'cobertor', 'edredom', 'fronha', 'quarto', 'dormir', 'sono', 'sonho',
      'descanso', 'deitar', 'acordar', 'soneca', 'cochilo', 'noite', 'pijama', 'beliche', 'casal', 'solteiro',
      'cabeceira', 'estrado', 'box', 'rede', 'preguica', 'despertador',
    ],
    near: [
      'sofa', 'poltrona', 'almofada', 'tapete', 'cortina', 'abajur', 'lampada', 'guarda-roupa', 'comoda', 'casa',
      'apartamento', 'hotel', 'hospital', 'leito', 'maca', 'cansaco', 'cansado', 'manha', 'madrugada', 'silencio',
      'escuro', 'frio', 'quente', 'conforto', 'macio', 'movel', 'madeira', 'pano', 'tecido', 'relaxar',
    ],
  },
  {
    id: 'cozinha',
    word: 'cozinha',
    stem: 'cozinh',
    vec: { casa: 10, comida: 9, trabalho: 4 },
    close: [
      'fogao', 'geladeira', 'pia', 'panela', 'frigideira', 'forno', 'micro-ondas', 'armario', 'bancada', 'mesa',
      'cozinhar', 'cozinheiro', 'chef', 'comida', 'receita', 'prato', 'copo', 'talher', 'faca', 'garfo',
      'colher', 'liquidificador', 'batedeira', 'airfryer', 'torneira', 'louca', 'esponja', 'detergente',
    ],
    near: [
      'sala', 'quarto', 'banheiro', 'casa', 'apartamento', 'restaurante', 'almoco', 'jantar', 'cafe', 'lanche',
      'ingrediente', 'tempero', 'sal', 'oleo', 'azeite', 'alho', 'cebola', 'agua', 'fogo', 'gas',
      'cheiro', 'sabor', 'fome', 'despensa', 'lixo', 'pano', 'avental', 'tabua', 'chaleira', 'cafeteira',
    ],
  },
  {
    id: 'relogio',
    word: 'relógio',
    stem: 'relog',
    vec: { tempo: 10, roupa: 7, tec: 6, dinheiro: 4 },
    close: [
      'hora', 'minuto', 'segundo', 'tempo', 'ponteiro', 'pulso', 'pulseira', 'despertador', 'alarme', 'cronometro',
      'digital', 'analogico', 'smartwatch', 'parede', 'horario', 'atraso', 'pontual', 'tique-taque', 'pilha', 'bateria',
      'mostrador', 'numero', 'ampulheta', 'calendario', 'data', 'rolex',
    ],
    near: [
      'dia', 'noite', 'manha', 'tarde', 'madrugada', 'semana', 'mes', 'ano', 'passado', 'futuro',
      'presente', 'pressa', 'espera', 'prazo', 'compromisso', 'agenda', 'acessorio', 'joia', 'anel', 'colar',
      'brinco', 'oculos', 'celular', 'ouro', 'prata', 'couro', 'vidro', 'mao', 'braco', 'presente',
    ],
  },
  {
    id: 'oculos',
    word: 'óculos',
    stem: 'ocul',
    vec: { roupa: 9, corpo: 8, tec: 3, dinheiro: 3 },
    close: [
      'lente', 'armacao', 'olho', 'visao', 'enxergar', 'grau', 'miopia', 'astigmatismo', 'otica', 'oftalmologista',
      'sol', 'escuro', 'haste', 'vidro', 'estojo', 'caixinha', 'flanela', 'limpar', 'rosto', 'nariz',
      'orelha', 'contato', 'lupa', 'binoculo', 'leitura', 'acessorio',
    ],
    near: [
      'cego', 'vista', 'ver', 'olhar', 'exame', 'medico', 'clinica', 'praia', 'luz', 'brilho',
      'sombra', 'chapeu', 'bone', 'relogio', 'roupa', 'estilo', 'moda', 'livro', 'tela', 'computador',
      'dirigir', 'cabeca', 'dor', 'foco', 'embaçado', 'transparente', 'plastico', 'metal', 'espelho', 'foto',
    ],
  },
  {
    id: 'sapato',
    word: 'sapato',
    stem: 'sapat',
    vec: { roupa: 10, corpo: 5, dinheiro: 4, lugar: 2 },
    close: [
      'tenis', 'calcado', 'bota', 'sandalia', 'chinelo', 'sapatilha', 'salto', 'pe', 'meia', 'cadarco',
      'sola', 'solado', 'couro', 'sapateiro', 'sapataria', 'numero', 'par', 'andar', 'caminhar', 'pisar',
      'mocassim', 'tamanco', 'palmilha', 'calcanhar', 'chuteira', 'pantufa',
    ],
    near: [
      'roupa', 'calca', 'camisa', 'camiseta', 'vestido', 'jaqueta', 'casaco', 'cinto', 'bolsa', 'mochila',
      'moda', 'estilo', 'loja', 'shopping', 'compra', 'festa', 'casamento', 'trabalho', 'escola', 'corrida',
      'rua', 'chao', 'lama', 'chuva', 'conforto', 'apertado', 'calo', 'dedo', 'perna', 'armario',
    ],
  },
  {
    id: 'dinheiro',
    word: 'dinheiro',
    stem: 'dinheir',
    vec: { dinheiro: 10, trabalho: 8, social: 5, lugar: 3 },
    close: [
      'nota', 'moeda', 'real', 'dolar', 'euro', 'banco', 'conta', 'pix', 'cartao', 'credito',
      'debito', 'salario', 'pagamento', 'pagar', 'comprar', 'vender', 'preco', 'valor', 'troco', 'carteira',
      'cofre', 'caixa', 'riqueza', 'rico', 'pobre', 'divida', 'emprestimo', 'juros', 'investimento', 'ouro',
    ],
    near: [
      'economia', 'financas', 'lucro', 'prejuizo', 'imposto', 'boleto', 'fatura', 'faturamento', 'renda', 'fortuna',
      'milionario', 'loteria', 'premio', 'aposta', 'trabalho', 'emprego', 'chefe', 'empresa', 'loja', 'mercado',
      'shopping', 'comercio', 'negocio', 'contrato', 'recibo', 'cheque', 'papel', 'bolso', 'gastar', 'economizar',
    ],
  },
  {
    id: 'cinema',
    word: 'cinema',
    stem: 'cinem',
    vec: { arte: 10, social: 8, lugar: 8, comida: 3, tec: 4 },
    close: [
      'filme', 'tela', 'pipoca', 'ingresso', 'bilheteria', 'sala', 'poltrona', 'sessao', 'diretor', 'ator',
      'atriz', 'elenco', 'roteiro', 'trailer', 'estreia', 'cartaz', 'dublado', 'legendado', 'oscar', 'hollywood',
      'projetor', 'escuro', 'som', 'refrigerante', '3d', 'imax',
    ],
    near: [
      'serie', 'novela', 'televisao', 'netflix', 'streaming', 'teatro', 'show', 'espetaculo', 'musica', 'trilha',
      'camera', 'cena', 'acao', 'comedia', 'terror', 'drama', 'romance', 'animacao', 'desenho', 'ficcao',
      'shopping', 'passeio', 'encontro', 'amigos', 'casal', 'noite', 'fim', 'semana', 'arte', 'cultura',
    ],
  },
  {
    id: 'festa',
    word: 'festa',
    stem: 'fest',
    vec: { social: 10, arte: 7, comida: 6, bebida: 7, tempo: 4, lugar: 5 },
    close: [
      'aniversario', 'balada', 'comemoracao', 'celebracao', 'musica', 'danca', 'dancar', 'dj', 'pista', 'convite',
      'convidado', 'amigos', 'bolo', 'vela', 'parabens', 'presente', 'balao', 'bexiga', 'decoracao', 'salao',
      'bebida', 'cerveja', 'drink', 'churrasco', 'carnaval', 'casamento', 'formatura', 'natal', 'reveillon',
    ],
    near: [
      'alegria', 'diversao', 'risada', 'sorriso', 'gente', 'multidao', 'barulho', 'som', 'caixa', 'luz',
      'noite', 'madrugada', 'sexta', 'sabado', 'feriado', 'bar', 'clube', 'show', 'palco', 'banda',
      'comida', 'salgadinho', 'brigadeiro', 'docinho', 'refrigerante', 'foto', 'roupa', 'fantasia', 'brinde', 'ressaca',
    ],
  },
  {
    id: 'musica',
    word: 'música',
    stem: 'music',
    vec: { arte: 10, social: 7, tec: 4, corpo: 2 },
    close: [
      'cancao', 'som', 'melodia', 'ritmo', 'letra', 'nota', 'acorde', 'cantor', 'cantora', 'cantar',
      'voz', 'banda', 'musico', 'instrumento', 'violao', 'guitarra', 'piano', 'bateria', 'show', 'concerto',
      'palco', 'album', 'disco', 'spotify', 'fone', 'radio', 'ouvir', 'escutar',
    ],
    near: [
      'danca', 'dancar', 'festa', 'balada', 'festival', 'clipe', 'video', 'youtube', 'microfone', 'estudio',
      'gravacao', 'produtor', 'dj', 'rock', 'pop', 'samba', 'pagode', 'funk', 'rap', 'sertanejo',
      'mpb', 'jazz', 'classica', 'eletronica', 'playlist', 'volume', 'caixa', 'ouvido', 'arte', 'cultura',
    ],
  },
  {
    id: 'bicicleta',
    word: 'bicicleta',
    stem: 'biciclet',
    vec: { transporte: 10, esporte: 8, corpo: 5, lugar: 3 },
    close: [
      'bike', 'pedal', 'pedalar', 'guidon', 'guidao', 'roda', 'pneu', 'aro', 'corrente', 'catraca',
      'marcha', 'freio', 'selim', 'banco', 'quadro', 'ciclista', 'ciclismo', 'ciclovia', 'capacete', 'campainha',
      'buzina', 'cestinha', 'garupa', 'trilha', 'passeio', 'caloi',
    ],
    near: [
      'moto', 'patinete', 'skate', 'patins', 'carro', 'onibus', 'rua', 'parque', 'estrada', 'asfalto',
      'esporte', 'exercicio', 'corrida', 'perna', 'equilibrio', 'velocidade', 'queda', 'ralado', 'bomba', 'ar',
      'oleo', 'oficina', 'cadeado', 'estacionamento', 'entrega', 'viagem', 'lazer', 'crianca', 'transporte', 'ecologico',
    ],
  },
  {
    id: 'barco',
    word: 'barco',
    stem: 'barc',
    vec: { transporte: 10, natureza: 8, lugar: 5, trabalho: 3 },
    close: [
      'navio', 'lancha', 'iate', 'canoa', 'caiaque', 'veleiro', 'jangada', 'balsa', 'embarcacao', 'mar',
      'rio', 'lago', 'oceano', 'agua', 'remo', 'remar', 'vela', 'motor', 'leme', 'ancora',
      'proa', 'popa', 'casco', 'capitao', 'marinheiro', 'porto', 'cais', 'marina', 'pesca',
    ],
    near: [
      'cruzeiro', 'submarino', 'jet-ski', 'praia', 'ilha', 'onda', 'vento', 'horizonte', 'viagem', 'passeio',
      'pescador', 'peixe', 'rede', 'vara', 'colete', 'salva-vidas', 'boia', 'farol', 'bussola', 'mapa',
      'pirata', 'tesouro', 'naufragio', 'afundar', 'flutuar', 'navegar', 'aviao', 'trem', 'carro', 'ferias',
    ],
  },
  {
    id: 'trem',
    word: 'trem',
    stem: 'trem',
    vec: { transporte: 10, lugar: 6, trabalho: 4, tec: 4 },
    close: [
      'metro', 'vagao', 'locomotiva', 'trilho', 'ferrovia', 'estacao', 'plataforma', 'maquinista', 'passageiro', 'bilhete',
      'passagem', 'catraca', 'embarque', 'viagem', 'maria-fumaca', 'bondinho', 'monotrilho', 'cptm', 'trem-bala', 'apito',
      'ferro', 'aco', 'tunel', 'ponte', 'carga', 'transporte',
    ],
    near: [
      'onibus', 'aviao', 'carro', 'navio', 'barco', 'cidade', 'centro', 'trabalho', 'fila', 'lotado',
      'banco', 'assento', 'porta', 'janela', 'velocidade', 'horario', 'atraso', 'mapa', 'linha', 'rota',
      'destino', 'mala', 'mochila', 'energia', 'eletrico', 'vapor', 'carvao', 'fumaca', 'barulho', 'estrada',
    ],
  },
  {
    id: 'espada',
    word: 'espada',
    stem: 'espad',
    vec: { fantasia: 10, esporte: 3, arte: 4, trabalho: 3 },
    close: [
      'lamina', 'corte', 'cortar', 'fio', 'ponta', 'punho', 'bainha', 'aco', 'ferro', 'metal',
      'forja', 'ferreiro', 'arma', 'guerreiro', 'cavaleiro', 'escudo', 'armadura', 'elmo', 'lanca', 'adaga',
      'faca', 'machado', 'katana', 'sabre', 'duelo', 'batalha', 'guerra', 'esgrima',
    ],
    near: [
      'arco', 'flecha', 'escudo', 'rei', 'castelo', 'medieval', 'dragao', 'heroi', 'vilao', 'luta',
      'combate', 'golpe', 'ataque', 'defesa', 'sangue', 'ferida', 'vitoria', 'honra', 'samurai', 'viking',
      'pirata', 'jogo', 'rpg', 'filme', 'fantasia', 'magia', 'poder', 'forca', 'ouro', 'prata',
    ],
  },
  {
    id: 'rei',
    word: 'rei',
    stem: 'rein',
    vec: { fantasia: 9, social: 7, lugar: 5, dinheiro: 6, tempo: 4 },
    close: [
      'rainha', 'principe', 'princesa', 'coroa', 'trono', 'castelo', 'palacio', 'reino', 'monarquia', 'monarca',
      'imperador', 'imperio', 'majestade', 'soberano', 'cetro', 'manto', 'nobre', 'nobreza', 'corte', 'guarda',
      'cavaleiro', 'duque', 'conde', 'barao', 'xadrez', 'baralho',
    ],
    near: [
      'poder', 'governo', 'lider', 'chefe', 'presidente', 'lei', 'ordem', 'guerra', 'exercito', 'espada',
      'escudo', 'ouro', 'tesouro', 'riqueza', 'joia', 'diamante', 'historia', 'medieval', 'europa', 'inglaterra',
      'leao', 'selva', 'conto', 'fada', 'dragao', 'torre', 'banquete', 'servo', 'povo', 'titulo',
    ],
  },
  {
    id: 'dragao',
    word: 'dragão',
    stem: 'drago',
    vec: { fantasia: 10, animal: 7, natureza: 5, arte: 5 },
    close: [
      'fogo', 'asa', 'voar', 'escama', 'garra', 'cauda', 'chama', 'monstro', 'fera', 'criatura',
      'mito', 'lenda', 'fantasia', 'magia', 'cavaleiro', 'espada', 'castelo', 'princesa', 'caverna', 'tesouro',
      'ouro', 'dinossauro', 'lagarto', 'serpente', 'reptil', 'batalha',
    ],
    near: [
      'heroi', 'mago', 'feiticeiro', 'bruxa', 'elfo', 'anao', 'orc', 'gigante', 'fenix', 'unicornio',
      'grifo', 'hidra', 'rpg', 'jogo', 'filme', 'serie', 'anime', 'livro', 'historia', 'medieval',
      'reino', 'rei', 'guerra', 'ataque', 'poder', 'forca', 'medo', 'perigo', 'ceu', 'montanha',
    ],
  },
  {
    id: 'medico',
    word: 'médico',
    stem: 'medic',
    vec: { trabalho: 10, corpo: 10, lugar: 5, social: 6 },
    close: [
      'doutor', 'doutora', 'medica', 'medicina', 'hospital', 'clinica', 'consultorio', 'consulta', 'paciente', 'enfermeiro',
      'enfermeira', 'cirurgiao', 'cirurgia', 'jaleco', 'estetoscopio', 'receita', 'remedio', 'medicamento', 'exame', 'diagnostico',
      'tratamento', 'saude', 'doenca', 'cura', 'plantao', 'pediatra', 'cardiologista',
    ],
    near: [
      'dentista', 'psicologo', 'fisioterapeuta', 'farmaceutico', 'farmacia', 'vacina', 'injecao', 'sangue', 'coracao', 'febre',
      'dor', 'emergencia', 'ambulancia', 'pronto-socorro', 'uti', 'luva', 'mascara', 'profissao', 'trabalho', 'estudo',
      'faculdade', 'diploma', 'salvar', 'vida', 'corpo', 'ajuda', 'cuidado', 'prescricao', 'atestado', 'plano',
    ],
  },
  {
    id: 'professor',
    word: 'professor',
    stem: 'profess',
    vec: { trabalho: 10, social: 8, arte: 4, lugar: 6 },
    close: [
      'professora', 'mestre', 'docente', 'escola', 'colegio', 'faculdade', 'universidade', 'aula', 'aluno', 'estudante',
      'ensinar', 'ensino', 'educacao', 'sala', 'quadro', 'lousa', 'giz', 'prova', 'nota', 'correcao',
      'materia', 'disciplina', 'livro', 'caderno', 'explicacao', 'turma', 'chamada',
    ],
    near: [
      'estudo', 'estudar', 'aprender', 'conhecimento', 'saber', 'diretor', 'coordenador', 'pedagogo', 'tutor', 'instrutor',
      'treinador', 'curso', 'palestra', 'seminario', 'trabalho', 'tarefa', 'dever', 'boletim', 'diploma', 'caneta',
      'apagador', 'mesa', 'microfone', 'voz', 'paciencia', 'profissao', 'salario', 'crianca', 'jovem', 'biblioteca',
    ],
  },
  {
    id: 'policia',
    word: 'polícia',
    stem: 'polic',
    vec: { trabalho: 10, lugar: 6, social: 7, transporte: 4 },
    close: [
      'policial', 'delegado', 'delegacia', 'viatura', 'sirene', 'farda', 'distintivo', 'algema', 'prisao', 'cadeia',
      'preso', 'ladrao', 'bandido', 'crime', 'criminoso', 'seguranca', 'lei', 'justica', 'investigacao', 'detetive',
      'patrulha', 'blitz', 'arma', 'pistola', 'colete', 'boletim', 'ocorrencia',
    ],
    near: [
      'bombeiro', 'exercito', 'soldado', 'guarda', 'vigilante', 'juiz', 'advogado', 'tribunal', 'multa', 'transito',
      'roubo', 'furto', 'assalto', 'fuga', 'perseguicao', 'denuncia', 'emergencia', 'telefone', '190', 'protecao',
      'ordem', 'cidade', 'rua', 'bairro', 'carro', 'moto', 'helicoptero', 'radio', 'coragem', 'perigo',
    ],
  },
  {
    id: 'astronauta',
    word: 'astronauta',
    stem: 'astron',
    vec: { tec: 9, transporte: 8, natureza: 7, trabalho: 7, fantasia: 4 },
    close: [
      'espaco', 'foguete', 'nave', 'nasa', 'lua', 'marte', 'planeta', 'estrela', 'galaxia', 'universo',
      'orbita', 'gravidade', 'traje', 'capacete', 'estacao', 'espacial', 'satelite', 'lancamento', 'missao', 'cosmonauta',
      'cometa', 'asteroide', 'telescopio', 'astronomia', 'terra', 'ceu',
    ],
    near: [
      'sol', 'eclipse', 'sistema', 'solar', 'via-lactea', 'buraco', 'negro', 'alienigena', 'et', 'ovni',
      'ciencia', 'cientista', 'fisica', 'tecnologia', 'robo', 'engenharia', 'piloto', 'aviao', 'voo', 'voar',
      'altura', 'oxigenio', 'vacuo', 'escuro', 'frio', 'flutuar', 'exploracao', 'descoberta', 'futuro', 'filme',
    ],
  },
  {
    id: 'camisa',
    word: 'camisa',
    stem: 'camis',
    vec: { roupa: 10, esporte: 4, dinheiro: 3, social: 3 },
    close: [
      'camiseta', 'blusa', 'polo', 'regata', 'manga', 'gola', 'botao', 'bolso', 'tecido', 'algodao',
      'pano', 'roupa', 'vestuario', 'vestir', 'uniforme', 'social', 'estampa', 'cor', 'tamanho', 'cabide',
      'guarda-roupa', 'armario', 'passar', 'ferro', 'lavar', 'costura',
    ],
    near: [
      'calca', 'bermuda', 'short', 'jaqueta', 'casaco', 'moletom', 'sueter', 'terno', 'gravata', 'vestido',
      'saia', 'meia', 'sapato', 'tenis', 'cueca', 'moda', 'estilo', 'loja', 'shopping', 'provador',
      'etiqueta', 'maquina', 'sabao', 'varal', 'dobrar', 'time', 'futebol', 'numero', 'corpo', 'peito',
    ],
  },
  {
    id: 'sofa',
    word: 'sofá',
    stem: 'sofa',
    vec: { casa: 10, social: 5, tempo: 3 },
    close: [
      'sala', 'poltrona', 'almofada', 'assento', 'sentar', 'deitar', 'conforto', 'macio', 'estofado', 'tecido',
      'couro', 'suede', 'retratil', 'reclinavel', 'televisao', 'tv', 'controle', 'tapete', 'mesa', 'centro',
      'movel', 'casa', 'apartamento', 'descanso', 'cochilo', 'manta',
    ],
    near: [
      'cama', 'cadeira', 'banco', 'puff', 'estante', 'rack', 'cortina', 'abajur', 'quadro', 'parede',
      'quarto', 'cozinha', 'visita', 'familia', 'amigos', 'conversa', 'filme', 'serie', 'netflix', 'pipoca',
      'videogame', 'preguica', 'domingo', 'noite', 'relaxar', 'gato', 'cachorro', 'loja', 'decoracao', 'espuma',
    ],
  },
  {
    id: 'laranja',
    word: 'laranja',
    stem: 'laranj',
    vec: { comida: 9, bebida: 8, natureza: 7, corpo: 3 },
    close: [
      'suco', 'fruta', 'citrica', 'citrico', 'limao', 'tangerina', 'mexerica', 'bergamota', 'pomelo', 'casca',
      'gomo', 'bagaco', 'semente', 'vitamina', 'espremedor', 'espremer', 'laranjeira', 'pomar', 'acido', 'azedo',
      'doce', 'cor', 'amarelo', 'vermelho', 'pera', 'bahia',
    ],
    near: [
      'banana', 'maca', 'uva', 'morango', 'abacaxi', 'manga', 'melancia', 'mamao', 'maracuja', 'acerola',
      'caju', 'goiaba', 'copo', 'jarra', 'gelo', 'acucar', 'agua', 'bebida', 'manha', 'cafe',
      'feira', 'mercado', 'hortifruti', 'arvore', 'planta', 'folha', 'saude', 'gripe', 'imunidade', 'bolo',
    ],
  },
  {
    id: 'gelo',
    word: 'gelo',
    stem: 'gel',
    vec: { clima: 10, bebida: 7, natureza: 8, casa: 4 },
    close: [
      'frio', 'gelado', 'congelado', 'congelar', 'freezer', 'geladeira', 'congelador', 'cubo', 'forma', 'agua',
      'neve', 'granizo', 'geada', 'geleira', 'iceberg', 'polo', 'antartida', 'artico', 'inverno', 'derreter',
      'temperatura', 'zero', 'sorvete', 'picole', 'raspadinha', 'cooler',
    ],
    near: [
      'bebida', 'copo', 'suco', 'refrigerante', 'cerveja', 'drink', 'caipirinha', 'whisky', 'bar', 'festa',
      'verao', 'calor', 'praia', 'sol', 'fogo', 'quente', 'vapor', 'chuva', 'vento', 'montanha',
      'esqui', 'patinacao', 'patins', 'pinguim', 'urso', 'polar', 'branco', 'transparente', 'duro', 'escorregar',
    ],
  },
];

/**
 * Vocabulário geral compartilhado (agrupado por domínio) para que QUALQUER palavra comum
 * em português que o jogador chutar tenha uma pontuação semântica realista e coerente!
 */
export const DOMAIN_VOCAB: ReadonlyArray<{ vec: AxisWeights; words: readonly string[] }> = [
  {
    vec: { comida: 10, casa: 3 },
    words: [
      'arroz', 'feijao', 'macarrao', 'lasanha', 'hamburguer', 'sanduiche', 'salada', 'sopa', 'caldo', 'ovo',
      'frango', 'peixe', 'carne', 'bife', 'porco', 'bacon', 'presunto', 'salsicha', 'linguica', 'queijo',
      'manteiga', 'requeijao', 'iogurte', 'batata', 'mandioca', 'cenoura', 'tomate', 'alface', 'cebola', 'alho',
      'pepino', 'brocolis', 'milho', 'ervilha', 'abobora', 'beterraba', 'couve', 'espinafre', 'feijoada', 'strogonoff',
      'risoto', 'sushi', 'yakisoba', 'taco', 'burrito', 'coxinha', 'pastel', 'empada', 'esfiha', 'kibe',
      'tapioca', 'cuscuz', 'pamonha', 'pipoca', 'amendoim', 'castanha', 'nozes', 'aveia', 'granola', 'cereal',
      'farinha', 'acucar', 'sal', 'pimenta', 'oregano', 'azeite', 'vinagre', 'ketchup', 'mostarda', 'maionese',
      'mel', 'geleia', 'doce', 'bolo', 'torta', 'pudim', 'mousse', 'pavê', 'churros', 'brigadeiro',
      'beijinho', 'pacoca', 'bala', 'chiclete', 'pirulito', 'biscoito', 'bolacha', 'cookie', 'brownie', 'panqueca',
      'waffle', 'omelete', 'farofa', 'vinagrete', 'comida', 'alimento', 'refeicao', 'almoco', 'jantar', 'lanche',
      'sobremesa', 'fome', 'comer', 'mastigar', 'sabor', 'gostoso', 'salgado', 'azedo', 'amargo', 'temperado',
      'maca', 'uva', 'morango', 'abacaxi', 'manga', 'melancia', 'melao', 'mamao', 'pera', 'pessego',
      'ameixa', 'cereja', 'kiwi', 'goiaba', 'maracuja', 'caju', 'acerola', 'jabuticaba', 'pitanga', 'abacate',
      'coco', 'limao', 'tangerina', 'fruta', 'verdura', 'legume', 'hortalica', 'ingrediente', 'receita', 'prato',
    ],
  },
  {
    vec: { bebida: 10, comida: 4, social: 3 },
    words: [
      'bebida', 'suco', 'refrigerante', 'coca', 'guarana', 'soda', 'cha', 'mate', 'chimarrao', 'terere',
      'leite', 'vitamina', 'milkshake', 'achocolatado', 'energetico', 'isotonico', 'vinho', 'espumante', 'champanhe', 'cachaca',
      'vodka', 'whisky', 'rum', 'tequila', 'gin', 'licor', 'saque', 'drink', 'coquetel', 'caipirinha',
      'batida', 'chopp', 'sede', 'beber', 'gole', 'copo', 'taca', 'caneca', 'garrafa', 'jarra',
      'lata', 'canudo', 'liquido', 'alcool', 'hidratacao', 'brinde', 'gelado', 'quente', 'refrescante', 'espuma',
    ],
  },
  {
    vec: { animal: 10, natureza: 6 },
    words: [
      'animal', 'bicho', 'leao', 'tigre', 'onca', 'leopardo', 'pantera', 'lobo', 'raposa', 'urso',
      'elefante', 'girafa', 'zebra', 'hipopotamo', 'rinoceronte', 'macaco', 'gorila', 'chimpanze', 'cavalo', 'egua',
      'burro', 'vaca', 'boi', 'bezerro', 'porco', 'ovelha', 'carneiro', 'cabra', 'bode', 'coelho',
      'rato', 'camundongo', 'hamster', 'esquilo', 'castor', 'tatu', 'tamandua', 'preguica', 'capivara', 'canguru',
      'coala', 'panda', 'camelo', 'lhama', 'veado', 'cervo', 'morcego', 'baleia', 'golfinho', 'tubarao',
      'foca', 'leao-marinho', 'pinguim', 'polvo', 'lula', 'agua-viva', 'estrela-do-mar', 'caranguejo', 'camarao', 'lagosta',
      'peixe', 'salmao', 'atum', 'sardinha', 'piranha', 'tartaruga', 'jabuti', 'jacare', 'crocodilo', 'cobra',
      'serpente', 'lagarto', 'camaleao', 'iguana', 'sapo', 'ra', 'perereca', 'passaro', 'ave', 'aguia',
      'falcao', 'coruja', 'papagaio', 'arara', 'tucano', 'pombo', 'pardal', 'beija-flor', 'galinha', 'galo',
      'pintinho', 'pato', 'ganso', 'cisne', 'peru', 'pavao', 'avestruz', 'flamingo', 'gaivota', 'urubu',
      'inseto', 'formiga', 'abelha', 'vespa', 'marimbondo', 'borboleta', 'mariposa', 'mosquito', 'pernilongo', 'mosca',
      'barata', 'besouro', 'joaninha', 'grilo', 'gafanhoto', 'cigarra', 'libelula', 'aranha', 'escorpiao', 'caracol',
      'lesma', 'minhoca', 'pet', 'selvagem', 'domestico', 'mamifero', 'reptil', 'anfibio', 'zoologico', 'fazenda',
    ],
  },
  {
    vec: { natureza: 10, clima: 5, lugar: 4 },
    words: [
      'natureza', 'planta', 'arvore', 'flor', 'rosa', 'girassol', 'orquidea', 'margarida', 'tulipa', 'cacto',
      'folha', 'galho', 'tronco', 'raiz', 'semente', 'grama', 'mato', 'capim', 'jardim', 'horta',
      'pomar', 'campo', 'mata', 'selva', 'bosque', 'parque', 'rio', 'riacho', 'corrego', 'lago',
      'lagoa', 'mar', 'oceano', 'onda', 'cachoeira', 'cascata', 'ilha', 'peninsula', 'deserto', 'duna',
      'oasis', 'pantanal', 'cerrado', 'caatinga', 'savana', 'tundra', 'vale', 'planicie', 'planalto', 'serra',
      'morro', 'pico', 'vulcao', 'lava', 'caverna', 'gruta', 'pedra', 'rocha', 'areia', 'barro',
      'lama', 'terra', 'solo', 'poeira', 'cristal', 'mineral', 'diamante', 'esmeralda', 'rubi', 'ouro',
      'prata', 'ferro', 'cobre', 'madeira', 'carvao', 'petroleo', 'oxigenio', 'ar', 'ambiente', 'ecologia',
    ],
  },
  {
    vec: { clima: 10, natureza: 6, tempo: 5 },
    words: [
      'clima', 'tempo', 'ceu', 'nuvem', 'sol', 'lua', 'estrela', 'vento', 'brisa', 'ventania',
      'furacao', 'tornado', 'ciclone', 'tempestade', 'temporal', 'trovao', 'relampago', 'raio', 'garoa', 'chuvisco',
      'neve', 'granizo', 'neblina', 'nevoeiro', 'geada', 'orvalho', 'arco-iris', 'calor', 'frio', 'morno',
      'quente', 'gelado', 'umido', 'seco', 'seca', 'enchente', 'alagamento', 'temperatura', 'grau', 'termometro',
      'verao', 'inverno', 'outono', 'primavera', 'estacao', 'previsao', 'sombra', 'luz', 'brilho', 'escuro',
    ],
  },
  {
    vec: { casa: 10, lugar: 4 },
    words: [
      'casa', 'apartamento', 'predio', 'mansao', 'chale', 'cabana', 'lar', 'moradia', 'quarto', 'sala',
      'banheiro', 'lavanderia', 'garagem', 'quintal', 'varanda', 'sacada', 'corredor', 'escada', 'elevador', 'telhado',
      'parede', 'teto', 'chao', 'piso', 'porta', 'janela', 'vidro', 'portao', 'muro', 'cerca',
      'chave', 'fechadura', 'campainha', 'mesa', 'cadeira', 'banco', 'estante', 'armario', 'guarda-roupa', 'comoda',
      'escrivaninha', 'prateleira', 'criado-mudo', 'espelho', 'quadro', 'tapete', 'cortina', 'persiana', 'lampada', 'lustre',
      'abajur', 'tomada', 'interruptor', 'ventilador', 'ar-condicionado', 'aquecedor', 'chuveiro', 'torneira', 'pia', 'vaso',
      'privada', 'banheira', 'toalha', 'sabonete', 'shampoo', 'escova', 'pasta', 'pente', 'vassoura', 'rodo',
      'balde', 'pano', 'aspirador', 'maquina', 'lavar', 'ferro', 'passar', 'varal', 'lixeira', 'lixo',
      'geladeira', 'freezer', 'fogao', 'forno', 'micro-ondas', 'panela', 'frigideira', 'prato', 'talher', 'faca',
      'garfo', 'colher', 'movel', 'decoracao', 'limpeza', 'arrumar', 'aluguel', 'condominio', 'vizinho', 'mudanca',
    ],
  },
  {
    vec: { tec: 10, trabalho: 5, social: 4 },
    words: [
      'tecnologia', 'eletronico', 'internet', 'wifi', 'rede', 'sinal', 'cabo', 'fio', 'tomada', 'bateria',
      'pilha', 'carregador', 'energia', 'eletricidade', 'tela', 'monitor', 'televisao', 'tv', 'controle', 'remoto',
      'tablet', 'notebook', 'laptop', 'teclado', 'mouse', 'fone', 'headset', 'microfone', 'camera', 'webcam',
      'impressora', 'scanner', 'pendrive', 'hd', 'ssd', 'chip', 'processador', 'placa', 'memoria', 'servidor',
      'nuvem', 'site', 'pagina', 'link', 'email', 'mensagem', 'chat', 'aplicativo', 'app', 'programa',
      'software', 'sistema', 'codigo', 'algoritmo', 'dados', 'arquivo', 'pasta', 'download', 'upload', 'senha',
      'login', 'conta', 'perfil', 'foto', 'video', 'audio', 'stream', 'live', 'podcast', 'robo',
      'inteligencia', 'artificial', 'satelite', 'radar', 'gps', 'drone', 'videogame', 'console', 'joystick', 'controle',
      'bluetooth', 'usb', 'pixel', 'digital', 'virtual', 'online', 'offline', 'bug', 'virus', 'hacker',
    ],
  },
  {
    vec: { transporte: 10, lugar: 4 },
    words: [
      'transporte', 'veiculo', 'moto', 'motocicleta', 'onibus', 'micro-onibus', 'van', 'caminhao', 'carreta', 'trator',
      'taxi', 'uber', 'ambulancia', 'viatura', 'patinete', 'skate', 'patins', 'helicoptero', 'jato', 'balao',
      'foguete', 'nave', 'navio', 'lancha', 'iate', 'canoa', 'caiaque', 'balsa', 'submarino', 'metro',
      'bonde', 'teleferico', 'estrada', 'rodovia', 'autoestrada', 'avenida', 'rua', 'esquina', 'calcada', 'faixa',
      'ponte', 'viaduto', 'tunel', 'rotatoria', 'semaforo', 'farol', 'placa', 'transito', 'engarrafamento', 'pedagio',
      'posto', 'gasolina', 'etanol', 'diesel', 'combustivel', 'motor', 'roda', 'pneu', 'volante', 'freio',
      'marcha', 'buzina', 'cinto', 'capacete', 'motorista', 'piloto', 'passageiro', 'passagem', 'bilhete', 'viagem',
      'passeio', 'corrida', 'velocidade', 'estacionamento', 'garagem', 'oficina', 'mecanico', 'aeroporto', 'rodoviaria', 'porto',
    ],
  },
  {
    vec: { esporte: 10, corpo: 5, social: 5 },
    words: [
      'esporte', 'jogo', 'partida', 'competicao', 'campeonato', 'torneio', 'olimpiada', 'copa', 'liga', 'final',
      'basquete', 'volei', 'handebol', 'tenis', 'pingue-pongue', 'badminton', 'golfe', 'beisebol', 'rugby', 'hoquei',
      'natacao', 'surfe', 'surf', 'skate', 'ciclismo', 'atletismo', 'corrida', 'maratona', 'salto', 'ginastica',
      'boxe', 'judo', 'karate', 'jiu-jitsu', 'mma', 'luta', 'esgrima', 'capoeira', 'xadrez', 'sinuca',
      'boliche', 'pesca', 'escalada', 'esqui', 'patinacao', 'academia', 'musculacao', 'crossfit', 'pilates', 'yoga',
      'treino', 'exercicio', 'alongamento', 'aquecimento', 'atleta', 'jogador', 'time', 'equipe', 'tecnico', 'treinador',
      'juiz', 'arbitro', 'torcida', 'torcedor', 'estadio', 'quadra', 'campo', 'piscina', 'pista', 'ringue',
      'bola', 'raquete', 'rede', 'cesta', 'gol', 'ponto', 'placar', 'vitoria', 'derrota', 'empate',
      'medalha', 'trofeu', 'ouro', 'prata', 'bronze', 'recorde', 'camisa', 'uniforme', 'chuteira', 'suor',
    ],
  },
  {
    vec: { arte: 10, social: 4 },
    words: [
      'arte', 'cultura', 'filme', 'serie', 'novela', 'documentario', 'desenho', 'animacao', 'anime', 'teatro',
      'peca', 'espetaculo', 'circo', 'palhaco', 'magico', 'show', 'concerto', 'festival', 'opera', 'ballet',
      'danca', 'pintura', 'quadro', 'tela', 'tinta', 'pincel', 'lapis', 'caneta', 'desenhar', 'pintar',
      'escultura', 'estatua', 'museu', 'galeria', 'exposicao', 'fotografia', 'foto', 'camera', 'retrato', 'arquitetura',
      'literatura', 'poesia', 'poema', 'conto', 'romance', 'fabula', 'historia', 'enredo', 'personagem', 'autor',
      'escritor', 'poeta', 'pintor', 'artista', 'ator', 'atriz', 'diretor', 'cantor', 'musico', 'compositor',
      'piano', 'teclado', 'guitarra', 'baixo', 'bateria', 'violino', 'violoncelo', 'flauta', 'saxofone', 'trompete',
      'clarinete', 'harpa', 'sanfona', 'acordeao', 'pandeiro', 'tambor', 'cavaquinho', 'cor', 'vermelho', 'azul',
      'amarelo', 'verde', 'roxo', 'rosa', 'preto', 'branco', 'cinza', 'marrom', 'dourado', 'prateado',
    ],
  },
  {
    vec: { trabalho: 10, dinheiro: 5, social: 4 },
    words: [
      'trabalho', 'emprego', 'profissao', 'carreira', 'escritorio', 'empresa', 'fabrica', 'industria', 'comercio', 'negocio',
      'chefe', 'patrao', 'gerente', 'diretor', 'funcionario', 'colega', 'equipe', 'cliente', 'reuniao', 'projeto',
      'meta', 'prazo', 'relatorio', 'planilha', 'apresentacao', 'contrato', 'curriculo', 'entrevista', 'estagio', 'salario',
      'ferias', 'folga', 'aposentadoria', 'sindicato', 'engenheiro', 'arquiteto', 'advogado', 'juiz', 'promotor', 'contador',
      'economista', 'administrador', 'jornalista', 'designer', 'programador', 'desenvolvedor', 'cientista', 'pesquisador', 'biologo', 'quimico',
      'fisico', 'psicologo', 'dentista', 'veterinario', 'farmaceutico', 'nutricionista', 'cozinheiro', 'chef', 'padeiro', 'garcom',
      'vendedor', 'caixa', 'motorista', 'piloto', 'mecanico', 'eletricista', 'encanador', 'pedreiro', 'carpinteiro', 'marceneiro',
      'pintor', 'jardineiro', 'porteiro', 'faxineiro', 'cabeleireiro', 'barbeiro', 'costureira', 'bombeiro', 'soldado', 'carteiro',
      'ferramenta', 'martelo', 'prego', 'parafuso', 'chave', 'alicate', 'serrote', 'furadeira', 'trena', 'escada',
      'estudo', 'faculdade', 'universidade', 'curso', 'aula', 'prova', 'diploma', 'formatura', 'caneta', 'caderno',
    ],
  },
  {
    vec: { corpo: 10, natureza: 2 },
    words: [
      'corpo', 'cabeca', 'rosto', 'face', 'cabelo', 'testa', 'sobrancelha', 'olho', 'cilios', 'nariz',
      'orelha', 'ouvido', 'boca', 'labio', 'dente', 'lingua', 'queixo', 'bochecha', 'barba', 'bigode',
      'pescoco', 'garganta', 'ombro', 'braco', 'cotovelo', 'pulso', 'mao', 'dedo', 'unha', 'peito',
      'torax', 'costas', 'coluna', 'cintura', 'barriga', 'umbigo', 'quadril', 'perna', 'coxa', 'joelho',
      'canela', 'tornozelo', 'pe', 'calcanhar', 'pele', 'osso', 'musculo', 'sangue', 'veia', 'coracao',
      'pulmao', 'cerebro', 'estomago', 'figado', 'rim', 'intestino', 'nervo', 'celula', 'dna', 'respirar',
      'respiracao', 'batimento', 'pulso', 'saude', 'doenca', 'febre', 'gripe', 'tosse', 'espirro', 'dor',
      'alergia', 'infeccao', 'ferida', 'machucado', 'cicatriz', 'fratura', 'remedio', 'vacina', 'vitamina', 'dieta',
      'sono', 'cansaco', 'forca', 'energia', 'suor', 'lagrima', 'visao', 'audicao', 'olfato', 'paladar',
      'tato', 'vida', 'morte', 'nascimento', 'crescimento', 'envelhecer', 'idade', 'peso', 'altura', 'beleza',
    ],
  },
  {
    vec: { roupa: 10, dinheiro: 3, social: 3 },
    words: [
      'roupa', 'vestuario', 'moda', 'estilo', 'look', 'camiseta', 'blusa', 'regata', 'polo', 'sueter',
      'moletom', 'casaco', 'jaqueta', 'blazer', 'terno', 'paleto', 'colete', 'gravata', 'calca', 'jeans',
      'bermuda', 'short', 'saia', 'vestido', 'macacao', 'pijama', 'robe', 'biquini', 'maio', 'sunga',
      'cueca', 'calcinha', 'sutia', 'meia', 'meia-calca', 'tenis', 'bota', 'sandalia', 'chinelo', 'sapatilha',
      'salto', 'pantufa', 'chapeu', 'bone', 'touca', 'gorro', 'boina', 'cachecol', 'lenco', 'luva',
      'cinto', 'bolsa', 'mochila', 'carteira', 'mala', 'guarda-chuva', 'anel', 'alianca', 'colar', 'corrente',
      'pulseira', 'brinco', 'piercing', 'broche', 'tiara', 'joia', 'bijuteria', 'perfume', 'maquiagem', 'batom',
      'esmalte', 'tecido', 'algodao', 'seda', 'la', 'linho', 'couro', 'veludo', 'renda', 'ziper',
      'botao', 'bolso', 'gola', 'manga', 'costura', 'agulha', 'linha', 'tesoura', 'cabide', 'manequim',
    ],
  },
  {
    vec: { lugar: 10, social: 4 },
    words: [
      'lugar', 'cidade', 'estado', 'pais', 'continente', 'mundo', 'planeta', 'brasil', 'europa', 'america',
      'asia', 'africa', 'bairro', 'centro', 'periferia', 'zona', 'vila', 'aldeia', 'interior', 'capital',
      'metropole', 'praca', 'parque', 'jardim', 'zoologico', 'museu', 'teatro', 'igreja', 'templo', 'catedral',
      'cemiterio', 'prefeitura', 'tribunal', 'delegacia', 'quartel', 'correio', 'banco', 'cartorio', 'biblioteca', 'livraria',
      'shopping', 'loja', 'mercado', 'supermercado', 'feira', 'acougue', 'padaria', 'farmacia', 'posto', 'oficina',
      'restaurante', 'lanchonete', 'pizzaria', 'churrascaria', 'cafeteria', 'sorveteria', 'bar', 'boteco', 'balada', 'clube',
      'hotel', 'pousada', 'resort', 'hostel', 'camping', 'fazenda', 'sitio', 'chacara', 'rancho', 'porto',
      'aeroporto', 'rodoviaria', 'estacao', 'terminal', 'fronteira', 'divisa', 'norte', 'sul', 'leste', 'oeste',
      'mapa', 'endereco', 'cep', 'rua', 'avenida', 'estrada', 'ponte', 'predio', 'torre', 'arranha-ceu',
    ],
  },
  {
    vec: { dinheiro: 10, trabalho: 4, lugar: 3 },
    words: [
      'economia', 'financas', 'moeda', 'nota', 'cedulas', 'real', 'dolar', 'euro', 'libra', 'bitcoin',
      'cripto', 'banco', 'agencia', 'caixa', 'cofre', 'conta', 'poupanca', 'corrente', 'pix', 'transferencia',
      'boleto', 'fatura', 'cheque', 'cartao', 'credito', 'debito', 'parcela', 'prestacao', 'emprestimo', 'financiamento',
      'hipoteca', 'juros', 'inflacao', 'imposto', 'taxa', 'tarifa', 'multa', 'desconto', 'promocao', 'oferta',
      'liquidacao', 'preco', 'valor', 'custo', 'gasto', 'despesa', 'receita', 'lucro', 'prejuizo', 'renda',
      'salario', 'bonus', 'comissao', 'gorjeta', 'troco', 'pagamento', 'compra', 'venda', 'comercio', 'mercado',
      'bolsa', 'acao', 'investimento', 'fundo', 'patrimonio', 'fortuna', 'riqueza', 'rico', 'pobre', 'miseria',
      'divida', 'falencia', 'calote', 'heranca', 'doacao', 'esmolas', 'aposta', 'loteria', 'premio', 'seguro',
    ],
  },
  {
    vec: { fantasia: 10, arte: 5 },
    words: [
      'fantasia', 'magia', 'feiticaria', 'feitico', 'pocao', 'varinha', 'cajado', 'grimorio', 'mago', 'bruxo',
      'bruxa', 'feiticeiro', 'fada', 'duende', 'gnomo', 'elfo', 'anao', 'orc', 'goblin', 'ogro',
      'troll', 'gigante', 'vampiro', 'lobisomem', 'zumbi', 'fantasma', 'esqueleto', 'mumia', 'demonio', 'anjo',
      'deus', 'deusa', 'heroi', 'heroina', 'vilao', 'monstro', 'fera', 'criatura', 'unicornio', 'fenix',
      'sereia', 'centauro', 'minotauro', 'medusa', 'kraken', 'guerreiro', 'cavaleiro', 'paladino', 'barbaro', 'arqueiro',
      'assassino', 'ladino', 'ninja', 'samurai', 'viking', 'pirata', 'gladiador', 'armadura', 'elmo', 'escudo',
      'lanca', 'machado', 'martelo', 'adaga', 'arco', 'flecha', 'catapulta', 'canhao', 'castelo', 'fortaleza',
      'torre', 'masmorra', 'labirinto', 'portal', 'tesouro', 'bau', 'mapa', 'missao', 'aventura', 'batalha',
      'guerra', 'duelo', 'poder', 'forca', 'energia', 'aura', 'cristal', 'runa', 'maldicao', 'bencao',
      'rpg', 'dado', 'tabuleiro', 'carta', 'baralho', 'xadrez', 'dama', 'domino', 'quebra-cabeca', 'brinquedo',
    ],
  },
  {
    vec: { social: 10, tempo: 2 },
    words: [
      'pessoa', 'gente', 'humano', 'homem', 'mulher', 'crianca', 'bebe', 'menino', 'menina', 'jovem',
      'adolescente', 'adulto', 'idoso', 'velho', 'familia', 'pai', 'mae', 'filho', 'filha', 'irmao',
      'irma', 'avo', 'tio', 'tia', 'primo', 'prima', 'sobrinho', 'neto', 'marido', 'esposa',
      'namorado', 'namorada', 'noivo', 'noiva', 'casal', 'sogro', 'sogra', 'cunhado', 'padrinho', 'madrinha',
      'amigo', 'amiga', 'amizade', 'colega', 'vizinho', 'conhecido', 'estranho', 'inimigo', 'rival', 'grupo',
      'turma', 'galera', 'multidao', 'povo', 'sociedade', 'comunidade', 'amor', 'paixao', 'carinho', 'afeto',
      'abraco', 'beijo', 'sorriso', 'risada', 'choro', 'alegria', 'felicidade', 'tristeza', 'raiva', 'odio',
      'medo', 'susto', 'surpresa', 'vergonha', 'orgulho', 'ciume', 'inveja', 'saudade', 'esperanca', 'fe',
      'paz', 'calma', 'ansiedade', 'estresse', 'coragem', 'confianca', 'respeito', 'verdade', 'mentira', 'segredo',
      'conversa', 'papo', 'fofoca', 'briga', 'discussao', 'desculpa', 'perdao', 'ajuda', 'favor', 'presente',
    ],
  },
  {
    vec: { tempo: 10, social: 2 },
    words: [
      'tempo', 'segundo', 'minuto', 'hora', 'dia', 'noite', 'manha', 'tarde', 'madrugada', 'meio-dia',
      'meia-noite', 'amanhecer', 'entardecer', 'anoitecer', 'hoje', 'ontem', 'amanha', 'semana', 'segunda', 'terca',
      'quarta', 'quinta', 'sexta', 'sabado', 'domingo', 'feriado', 'fim', 'mes', 'janeiro', 'fevereiro',
      'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
      'ano', 'decada', 'seculo', 'milenio', 'passado', 'presente', 'futuro', 'historia', 'memoria', 'lembranca',
      'calendario', 'agenda', 'data', 'prazo', 'horario', 'atraso', 'pressa', 'espera', 'demora', 'rapido',
      'devagar', 'lento', 'cedo', 'tarde', 'sempre', 'nunca', 'agora', 'depois', 'antes', 'inicio',
      'comeco', 'meio', 'fim', 'final', 'eterno', 'infinito', 'momento', 'instante', 'epoca', 'era',
    ],
  },
];

/**
 * Micro-clusters semânticos (72 subtemas com ~650 substantivos concretos em PT-BR).
 * TODA palavra listada em `secrets` pode ser sorteada aleatoriamente como palavra secreta do Contexto!
 * Palavras do mesmo cluster ficam no topo (#2..#35); clusters ligados em `links` ficam logo abaixo (#36..#165);
 * e o resto usa os 18 eixos semânticos — garantindo >600 palavras secretas imprevisíveis sem IA e sem pesar!
 */
export interface SemanticClusterDef {
  id: string;
  vec: AxisWeights;
  /** Clusters vizinhos muito relacionados (ex.: frutas <-> sucos, praia <-> barcos). */
  links: readonly string[];
  /** Palavras secretas sorteadas (com acentuação bonita) + vizinhas imediatas entre si. */
  secrets: readonly string[];
  /** Palavras extras do mesmo micro-tema que ajudam nos chutes (não precisam ser sorteadas). */
  extras?: readonly string[];
}

export const SEMANTIC_CLUSTERS: readonly SemanticClusterDef[] = [
  // ---- COMIDA & BEBIDA ----
  {
    id: 'frutas',
    vec: { comida: 10, natureza: 7, bebida: 4 },
    links: ['sucos', 'doces', 'plantas', 'mercado'],
    secrets: ['abacaxi', 'morango', 'melancia', 'manga', 'uva', 'maçã', 'limão', 'abacate', 'coco', 'mamão', 'pêssego', 'cereja', 'maracujá', 'goiaba', 'caju', 'pera', 'kiwi', 'tangerina'],
    extras: ['fruta', 'casca', 'semente', 'pomar', 'feira', 'hortifruti', 'salada', 'madura', 'doce', 'azedo', 'vitamina'],
  },
  {
    id: 'legumes_verduras',
    vec: { comida: 10, natureza: 6, casa: 3 },
    links: ['frutas', 'cozinha_itens', 'almoco', 'mercado'],
    secrets: ['batata', 'cenoura', 'tomate', 'cebola', 'alho', 'alface', 'milho', 'abóbora', 'pepino', 'brócolis', 'mandioca', 'beterraba', 'pimentão', 'berinjela'],
    extras: ['verdura', 'legume', 'salada', 'horta', 'tempero', 'verde', 'cru', 'cozido', 'sopa', 'caldo'],
  },
  {
    id: 'doces_sobremesas',
    vec: { comida: 10, social: 4, casa: 3 },
    links: ['padaria', 'frutas', 'festas', 'cafeteria'],
    secrets: ['brigadeiro', 'bolo', 'pudim', 'torta', 'biscoito', 'paçoca', 'churros', 'pipoca', 'chiclete', 'pirulito', 'brownie', 'mousse', 'panqueca', 'geleia', 'mel', 'açaí', 'picolé'],
    extras: ['doce', 'sobremesa', 'açúcar', 'recheio', 'calda', 'cobertura', 'confeitaria', 'bala', 'caramelo', 'leite condensado'],
  },
  {
    id: 'lanches_fastfood',
    vec: { comida: 10, social: 6, lugar: 4 },
    links: ['padaria', 'massas', 'refrigerantes', 'carnes'],
    secrets: ['hambúrguer', 'sanduíche', 'pastel', 'coxinha', 'esfiha', 'empada', 'tapioca', 'omelete', 'lasanha', 'macarrão', 'sushi', 'taco', 'hotdog'],
    extras: ['lanche', 'salgado', 'fritura', 'ketchup', 'mostarda', 'maionese', 'batata frita', 'lanchonete', 'delivery', 'fome'],
  },
  {
    id: 'almoco_brasileiro',
    vec: { comida: 10, casa: 6 },
    links: ['carnes', 'legumes_verduras', 'cozinha_itens', 'lanches_fastfood'],
    secrets: ['arroz', 'feijão', 'feijoada', 'farofa', 'strogonoff', 'risoto', 'sopa', 'cuscuz', 'pamonha', 'queijo', 'manteiga', 'ovo', 'bacon', 'presunto', 'linguiça'],
    extras: ['almoço', 'jantar', 'refeição', 'prato', 'garfo', 'faca', 'sal', 'azeite', 'tempero', 'caseiro'],
  },
  {
    id: 'carnes',
    vec: { comida: 10, social: 6, animal: 4 },
    links: ['almoco_brasileiro', 'lanches_fastfood', 'bebidas_alcoolicas', 'fogo_calor'],
    secrets: ['picanha', 'costela', 'bife', 'frango', 'salmão', 'camarão', 'carne', 'salsicha'],
    extras: ['churrasco', 'açougue', 'grelha', 'espeto', 'brasa', 'churrasqueira', 'boi', 'porco', 'peixe', 'sal grosso'],
  },
  {
    id: 'padaria',
    vec: { comida: 10, casa: 5, lugar: 4 },
    links: ['cafeteria', 'doces_sobremesas', 'lanches_fastfood'],
    secrets: ['torrada', 'croissant', 'rosca', 'farinha', 'fermento', 'requeijão', 'iogurte', 'manteiga', 'padaria'],
    extras: ['pão', 'padeiro', 'forno', 'massa', 'trigo', 'manhã', 'café', 'fatia', 'crocante'],
  },
  {
    id: 'sucos_bebidas',
    vec: { bebida: 10, comida: 5, clima: 4 },
    links: ['frutas', 'cafeteria', 'bebidas_alcoolicas', 'frio_gelo'],
    secrets: ['suco', 'refrigerante', 'guaraná', 'chá', 'leite', 'vitamina', 'milkshake', 'energético', 'chimarrão', 'limonada'],
    extras: ['bebida', 'copo', 'canudo', 'garrafa', 'lata', 'sede', 'beber', 'gelado', 'gelo', 'refrescante'],
  },
  {
    id: 'bebidas_alcoolicas',
    vec: { bebida: 10, social: 9, lugar: 5 },
    links: ['sucos_bebidas', 'festas', 'carnes'],
    secrets: ['vinho', 'chopp', 'cachaça', 'caipirinha', 'vodka', 'whisky', 'champanhe', 'boteco'],
    extras: ['cerveja', 'bar', 'álcool', 'copo', 'taça', 'brinde', 'espuma', 'ressaca', 'gelada', 'garrafa', 'amigos'],
  },

  // ---- ANIMAIS ----
  {
    id: 'felinos_selvagens',
    vec: { animal: 10, natureza: 8 },
    links: ['animais_savana', 'animais_domesticos', 'floresta_biomas'],
    secrets: ['leão', 'tigre', 'onça', 'pantera', 'leopardo', 'lobo', 'raposa', 'urso', 'panda'],
    extras: ['felino', 'garra', 'presa', 'caça', 'selva', 'selvagem', 'rugido', 'pelo', 'fera', 'zoológico'],
  },
  {
    id: 'animais_savana',
    vec: { animal: 10, natureza: 8 },
    links: ['felinos_selvagens', 'animais_fazenda', 'floresta_biomas'],
    secrets: ['elefante', 'girafa', 'zebra', 'hipopótamo', 'rinoceronte', 'macaco', 'gorila', 'canguru', 'coala', 'camelo', 'capivara', 'tamanduá', 'tatu'],
    extras: ['savana', 'áfrica', 'zoológico', 'selvagem', 'mamífero', 'tromba', 'pescoço', 'bicho', 'floresta'],
  },
  {
    id: 'animais_fazenda',
    vec: { animal: 10, natureza: 6, comida: 4, lugar: 4 },
    links: ['animais_domesticos', 'aves', 'carnes'],
    secrets: ['cavalo', 'vaca', 'porco', 'ovelha', 'cabra', 'galinha', 'galo', 'pato', 'burro', 'coelho', 'hamster', 'esquilo'],
    extras: ['fazenda', 'sítio', 'curral', 'pasto', 'leite', 'ovo', 'lã', 'campo', 'rural', 'celeiro'],
  },
  {
    id: 'animais_marinhos',
    vec: { animal: 10, natureza: 9 },
    links: ['praia_mar', 'navegacao', 'repteis_anfibios'],
    secrets: ['tubarão', 'baleia', 'golfinho', 'polvo', 'pinguim', 'foca', 'caranguejo', 'tartaruga', 'peixe', 'lula', 'estrela-do-mar', 'cavalo-marinho'],
    extras: ['mar', 'oceano', 'água', 'nadar', 'barbatana', 'aquário', 'mergulho', 'pesca', 'escama', 'coral'],
  },
  {
    id: 'aves',
    vec: { animal: 10, natureza: 8, clima: 4 },
    links: ['animais_fazenda', 'floresta_biomas', 'aviacao'],
    secrets: ['águia', 'coruja', 'papagaio', 'arara', 'tucano', 'pombo', 'falcão', 'flamingo', 'cisne', 'pavão', 'avestruz', 'gaivota', 'beija-flor', 'pássaro'],
    extras: ['ave', 'asa', 'pena', 'bico', 'ninho', 'voar', 'céu', 'canto', 'gaiola', 'ovo'],
  },
  {
    id: 'repteis_anfibios',
    vec: { animal: 10, natureza: 8, fantasia: 3 },
    links: ['animais_marinhos', 'insetos', 'monstros_fantasia'],
    secrets: ['cobra', 'jacaré', 'crocodilo', 'lagarto', 'camaleão', 'sapo', 'dinossauro', 'iguana', 'morcego'],
    extras: ['réptil', 'anfíbio', 'escama', 'veneno', 'pântano', 'rio', 'selva', 'rastejar', 'língua', 'presa'],
  },
  {
    id: 'insetos',
    vec: { animal: 9, natureza: 8, casa: 3 },
    links: ['plantas', 'repteis_anfibios', 'floresta_biomas'],
    secrets: ['borboleta', 'abelha', 'formiga', 'aranha', 'mosquito', 'barata', 'joaninha', 'escorpião', 'grilo', 'besouro', 'libélula', 'caracol', 'minhoca'],
    extras: ['inseto', 'asa', 'picada', 'teia', 'mel', 'colmeia', 'formigueiro', 'jardim', 'pequeno', 'antena'],
  },

  // ---- NATUREZA, CLIMA & ESPAÇO ----
  {
    id: 'plantas',
    vec: { natureza: 10, casa: 4 },
    links: ['floresta_biomas', 'frutas', 'insetos'],
    secrets: ['árvore', 'flor', 'girassol', 'rosa', 'cacto', 'orquídea', 'grama', 'semente', 'jardim', 'folha', 'raiz'],
    extras: ['planta', 'vaso', 'terra', 'rega', 'água', 'sol', 'verde', 'pétala', 'espinho', 'botânica'],
  },
  {
    id: 'floresta_biomas',
    vec: { natureza: 10, lugar: 8, clima: 5 },
    links: ['plantas', 'montanha_relevo', 'praia_mar', 'felinos_selvagens'],
    secrets: ['cachoeira', 'rio', 'lago', 'deserto', 'ilha', 'caverna', 'vulcão', 'pantanal', 'amazônia', 'selva', 'parque'],
    extras: ['floresta', 'mata', 'natureza', 'trilha', 'paisagem', 'terra', 'água', 'pedra', 'aventura', 'acampamento'],
  },
  {
    id: 'clima_fenomenos',
    vec: { clima: 10, natureza: 9, tempo: 5 },
    links: ['frio_gelo', 'fogo_calor', 'espaco_cosmos'],
    secrets: ['nuvem', 'tempestade', 'trovão', 'relâmpago', 'arco-íris', 'vento', 'furacão', 'tornado', 'neblina', 'neve', 'granizo'],
    extras: ['chuva', 'céu', 'clima', 'tempo', 'previsão', 'molhado', 'raio', 'ventania', 'guarda-chuva'],
  },
  {
    id: 'frio_gelo',
    vec: { clima: 10, natureza: 7, casa: 4 },
    links: ['clima_fenomenos', 'sucos_bebidas', 'roupas_frio'],
    secrets: ['inverno', 'iceberg', 'geleira', 'freezer', 'geladeira', 'cobertor'],
    extras: ['gelo', 'frio', 'neve', 'gelado', 'congelar', 'temperatura', 'pinguim', 'polo', 'casaco'],
  },
  {
    id: 'fogo_calor',
    vec: { natureza: 8, clima: 8, casa: 5 },
    links: ['carnes', 'cozinha_itens', 'clima_fenomenos'],
    secrets: ['fogueira', 'vulcão', 'chama', 'brasa', 'fumaça', 'vela', 'fósforo', 'isqueiro', 'bombeiro', 'verão'],
    extras: ['fogo', 'calor', 'quente', 'incêndio', 'queimar', 'carvão', 'lenha', 'sol', 'cinza', 'faísca'],
  },
  {
    id: 'espaco_cosmos',
    vec: { natureza: 9, tec: 7, tempo: 6, transporte: 5 },
    links: ['clima_fenomenos', 'aviacao', 'ciencia'],
    secrets: ['lua', 'estrela', 'planeta', 'foguete', 'galáxia', 'cometa', 'satélite', 'telescópio', 'eclipse', 'marte', 'universo', 'meteoro'],
    extras: ['sol', 'espaço', 'astronauta', 'nave', 'órbita', 'gravidade', 'céu', 'noite', 'astronomia', 'nasa'],
  },

  // ---- CASA, MÓVEIS & OBJETOS ----
  {
    id: 'quarto_sono',
    vec: { casa: 10, tempo: 6, corpo: 5 },
    links: ['sala_moveis', 'banheiro', 'roupas_basicas'],
    secrets: ['colchão', 'travesseiro', 'lençol', 'edredom', 'pijama', 'despertador', 'abajur', 'quarto', 'rede', 'cortina'],
    extras: ['cama', 'dormir', 'sono', 'sonho', 'noite', 'acordar', 'cobertor', 'fronha', 'guarda-roupa'],
  },
  {
    id: 'sala_moveis',
    vec: { casa: 10, social: 4 },
    links: ['quarto_sono', 'cozinha_itens', 'eletronicos_casa'],
    secrets: ['poltrona', 'cadeira', 'mesa', 'estante', 'tapete', 'espelho', 'quadro', 'armário', 'janela', 'porta', 'escada', 'elevador', 'telhado', 'varanda'],
    extras: ['sofá', 'sala', 'casa', 'apartamento', 'móvel', 'parede', 'teto', 'chão', 'decoração', 'almofada'],
  },
  {
    id: 'cozinha_itens',
    vec: { casa: 10, comida: 8 },
    links: ['almoco_brasileiro', 'legumes_verduras', 'sala_moveis'],
    secrets: ['fogão', 'forno', 'panela', 'frigideira', 'micro-ondas', 'liquidificador', 'cafeteira', 'prato', 'garfo', 'colher', 'faca', 'copo', 'garrafa', 'xícara', 'pia', 'torneira'],
    extras: ['cozinha', 'geladeira', 'talher', 'cozinhar', 'receita', 'louça', 'armário', 'bancada', 'avental'],
  },
  {
    id: 'banheiro_limpeza',
    vec: { casa: 10, corpo: 6 },
    links: ['quarto_sono', 'saude_remedios', 'cozinha_itens'],
    secrets: ['chuveiro', 'toalha', 'sabonete', 'shampoo', 'escova', 'banheira', 'vassoura', 'aspirador', 'balde', 'esponja', 'perfume', 'pente'],
    extras: ['banheiro', 'banho', 'água', 'lavar', 'limpar', 'limpeza', 'higiene', 'sabão', 'pia', 'espelho', 'detergente'],
  },
  {
    id: 'ferramentas',
    vec: { trabalho: 9, casa: 8, tec: 4 },
    links: ['profissoes_obra', 'carros_estrada', 'sala_moveis'],
    secrets: ['martelo', 'prego', 'parafuso', 'alicate', 'serrote', 'furadeira', 'tesoura', 'chave', 'cadeado', 'lanterna', 'corda', 'trena', 'pincel'],
    extras: ['ferramenta', 'oficina', 'conserto', 'obra', 'madeira', 'ferro', 'metal', 'caixa', 'chave de fenda', 'construção'],
  },

  // ---- TECNOLOGIA & GAMES ----
  {
    id: 'eletronicos_casa',
    vec: { tec: 10, casa: 8, arte: 5 },
    links: ['computacao', 'celulares_redes', 'cinema_tv', 'sala_moveis'],
    secrets: ['televisão', 'controle', 'ventilador', 'ar-condicionado', 'lâmpada', 'bateria', 'pilha', 'tomada', 'rádio', 'câmera', 'drone', 'robô'],
    extras: ['eletrônico', 'energia', 'eletricidade', 'fio', 'cabo', 'botão', 'tela', 'ligar', 'tecnologia'],
  },
  {
    id: 'computacao',
    vec: { tec: 10, trabalho: 8 },
    links: ['celulares_redes', 'eletronicos_casa', 'games_jogos'],
    secrets: ['notebook', 'teclado', 'mouse', 'monitor', 'impressora', 'pendrive', 'internet', 'wifi', 'servidor', 'senha', 'vírus', 'programador'],
    extras: ['computador', 'pc', 'tela', 'código', 'software', 'programa', 'site', 'email', 'arquivo', 'dados', 'nuvem'],
  },
  {
    id: 'celulares_redes',
    vec: { tec: 10, social: 9 },
    links: ['computacao', 'eletronicos_casa', 'musica_show'],
    secrets: ['smartphone', 'carregador', 'fone', 'microfone', 'aplicativo', 'mensagem', 'foto', 'vídeo', 'selfie', 'podcast', 'tablet'],
    extras: ['celular', 'telefone', 'tela', 'bateria', 'whatsapp', 'instagram', 'youtube', 'chamada', 'notificação', 'bluetooth'],
  },
  {
    id: 'games_jogos',
    vec: { tec: 7, fantasia: 7, social: 7, esporte: 4 },
    links: ['computacao', 'fantasia_medieval', 'monstros_fantasia'],
    secrets: ['videogame', 'xadrez', 'baralho', 'dado', 'dominó', 'quebra-cabeça', 'tabuleiro', 'brinquedo', 'boneca', 'pipa'],
    extras: ['jogo', 'jogar', 'controle', 'console', 'carta', 'peça', 'partida', 'fase', 'chefe', 'vitória', 'diversão'],
  },

  // ---- TRANSPORTE ----
  {
    id: 'carros_estrada',
    vec: { transporte: 10, lugar: 5, tec: 5 },
    links: ['duas_rodas', 'transporte_publico', 'ferramentas'],
    secrets: ['moto', 'caminhão', 'táxi', 'ambulância', 'trator', 'volante', 'pneu', 'semáforo', 'estrada', 'ponte', 'túnel', 'garagem', 'gasolina', 'motor'],
    extras: ['carro', 'automóvel', 'veículo', 'rua', 'trânsito', 'motorista', 'dirigir', 'freio', 'roda', 'asfalto', 'farol'],
  },
  {
    id: 'duas_rodas',
    vec: { transporte: 10, esporte: 8 },
    links: ['carros_estrada', 'esportes_individuais'],
    secrets: ['patinete', 'skate', 'patins', 'capacete', 'pedal', 'ciclovia'],
    extras: ['bicicleta', 'bike', 'moto', 'roda', 'equilíbrio', 'parque', 'passeio', 'corrida', 'guidao'],
  },
  {
    id: 'transporte_publico',
    vec: { transporte: 10, lugar: 7, trabalho: 4 },
    links: ['carros_estrada', 'aviacao', 'cidade_lugares'],
    secrets: ['ônibus', 'metrô', 'vagão', 'estação', 'trilho', 'bilhete', 'passagem', 'rodoviária'],
    extras: ['trem', 'passageiro', 'catraca', 'fila', 'viagem', 'cidade', 'horário', 'parada', 'plataforma'],
  },
  {
    id: 'aviacao',
    vec: { transporte: 10, tec: 7, clima: 4, lugar: 6 },
    links: ['espaco_cosmos', 'aves', 'transporte_publico', 'viagem_turismo'],
    secrets: ['helicóptero', 'aeroporto', 'piloto', 'paraquedas', 'balão', 'passaporte', 'mala', 'turbina'],
    extras: ['avião', 'voo', 'voar', 'asa', 'céu', 'nuvem', 'viagem', 'bagagem', 'pouso', 'decolagem'],
  },
  {
    id: 'navegacao',
    vec: { transporte: 10, natureza: 8, lugar: 5 },
    links: ['praia_mar', 'animais_marinhos', 'piratas_aventura'],
    secrets: ['navio', 'lancha', 'canoa', 'submarino', 'âncora', 'farol', 'bússola', 'porto', 'remo', 'cruzeiro'],
    extras: ['barco', 'mar', 'rio', 'água', 'capitão', 'marinheiro', 'vela', 'navegar', 'pesca', 'ilha'],
  },

  // ---- ESPORTES ----
  {
    id: 'esportes_bola',
    vec: { esporte: 10, social: 7, corpo: 5 },
    links: ['esportes_individuais', 'lutas', 'academia'],
    secrets: ['basquete', 'vôlei', 'tênis', 'handebol', 'golfe', 'beisebol', 'boliche', 'sinuca', 'bola', 'estádio', 'troféu', 'medalha', 'goleiro', 'chuteira', 'raquete'],
    extras: ['futebol', 'esporte', 'jogo', 'quadra', 'campo', 'gol', 'cesta', 'rede', 'time', 'jogador', 'campeonato', 'torcida'],
  },
  {
    id: 'esportes_individuais',
    vec: { esporte: 10, corpo: 8, natureza: 4 },
    links: ['esportes_bola', 'academia', 'duas_rodas', 'praia_mar'],
    secrets: ['natação', 'surfe', 'corrida', 'maratona', 'escalada', 'esqui', 'ginástica', 'piscina', 'prancha', 'pesca'],
    extras: ['esporte', 'atleta', 'treino', 'competição', 'olimpíada', 'recorde', 'velocidade', 'água', 'pista'],
  },
  {
    id: 'lutas',
    vec: { esporte: 10, corpo: 8 },
    links: ['esportes_bola', 'academia', 'fantasia_medieval'],
    secrets: ['boxe', 'judô', 'karatê', 'capoeira', 'esgrima', 'ringue', 'luva'],
    extras: ['luta', 'combate', 'golpe', 'soco', 'chute', 'faixa', 'tatame', 'campeão', 'treino', 'força'],
  },
  {
    id: 'academia',
    vec: { esporte: 9, corpo: 10 },
    links: ['esportes_individuais', 'lutas', 'corpo_partes'],
    secrets: ['academia', 'musculação', 'haltere', 'esteira', 'yoga', 'pilates', 'suor', 'dieta'],
    extras: ['treino', 'exercício', 'músculo', 'força', 'saúde', 'peso', 'alongamento', 'atleta', 'energia'],
  },

  // ---- ARTE, MÚSICA & ENTRETENIMENTO ----
  {
    id: 'instrumentos',
    vec: { arte: 10, social: 5 },
    links: ['musica_show', 'cinema_tv'],
    secrets: ['guitarra', 'piano', 'bateria', 'violino', 'flauta', 'saxofone', 'trompete', 'sanfona', 'pandeiro', 'tambor', 'harpa', 'cavaquinho'],
    extras: ['violão', 'instrumento', 'música', 'corda', 'tecla', 'nota', 'acorde', 'tocar', 'som', 'banda', 'orquestra'],
  },
  {
    id: 'musica_show',
    vec: { arte: 10, social: 8 },
    links: ['instrumentos', 'festas', 'cinema_tv'],
    secrets: ['cantor', 'banda', 'show', 'palco', 'concerto', 'samba', 'rock', 'funk', 'sertanejo', 'dança', 'disco'],
    extras: ['música', 'canção', 'voz', 'letra', 'ritmo', 'melodia', 'microfone', 'festival', 'dj', 'ouvir'],
  },
  {
    id: 'cinema_tv',
    vec: { arte: 10, social: 7, lugar: 5 },
    links: ['musica_show', 'leitura_escrita', 'teatro_circo'],
    secrets: ['filme', 'série', 'novela', 'desenho', 'anime', 'pipoca', 'ingresso', 'ator', 'diretor', 'roteiro', 'oscar'],
    extras: ['cinema', 'tela', 'televisão', 'streaming', 'cena', 'comédia', 'terror', 'ação', 'poltrona', 'trailer'],
  },
  {
    id: 'teatro_circo',
    vec: { arte: 10, social: 8, lugar: 6 },
    links: ['cinema_tv', 'festas', 'pintura_museu'],
    secrets: ['teatro', 'circo', 'palhaço', 'mágico', 'ballet', 'ópera', 'máscara', 'fantoche'],
    extras: ['palco', 'espetáculo', 'plateia', 'aplauso', 'cortina', 'lona', 'artista', 'show', 'cultura'],
  },
  {
    id: 'pintura_museu',
    vec: { arte: 10, lugar: 5 },
    links: ['leitura_escrita', 'teatro_circo', 'cores'],
    secrets: ['pintura', 'escultura', 'estátua', 'museu', 'fotografia', 'tinta', 'aquarela', 'grafite', 'retrato'],
    extras: ['arte', 'quadro', 'tela', 'pincel', 'pintor', 'artista', 'galeria', 'exposição', 'desenho', 'cor'],
  },
  {
    id: 'leitura_escrita',
    vec: { arte: 9, trabalho: 8, casa: 4 },
    links: ['escola_estudo', 'cinema_tv', 'pintura_museu'],
    secrets: ['biblioteca', 'caderno', 'jornal', 'revista', 'dicionário', 'poesia', 'carta', 'caneta', 'lápis', 'borracha', 'papel', 'gibi'],
    extras: ['livro', 'página', 'ler', 'leitura', 'escrever', 'texto', 'palavra', 'autor', 'história', 'romance'],
  },
  {
    id: 'cores',
    vec: { arte: 8, natureza: 4 },
    links: ['pintura_museu', 'clima_fenomenos'],
    secrets: ['vermelho', 'azul', 'amarelo', 'verde', 'roxo', 'preto', 'branco', 'dourado', 'prateado'],
    extras: ['cor', 'laranja', 'rosa', 'cinza', 'marrom', 'colorido', 'tinta', 'tom', 'arco-íris', 'brilho'],
  },

  // ---- ESCOLA, SAÚDE & PROFISSÕES ----
  {
    id: 'escola_estudo',
    vec: { trabalho: 10, lugar: 8, social: 6 },
    links: ['leitura_escrita', 'profissoes_servicos', 'ciencia'],
    secrets: ['faculdade', 'universidade', 'aluno', 'prova', 'mochila', 'lousa', 'giz', 'régua', 'diploma', 'formatura', 'recreio', 'matemática', 'geografia'],
    extras: ['escola', 'colégio', 'professor', 'aula', 'estudo', 'estudar', 'nota', 'sala', 'caderno', 'educação'],
  },
  {
    id: 'saude_remedios',
    vec: { corpo: 10, trabalho: 7, lugar: 6 },
    links: ['corpo_partes', 'rosto_sentidos', 'profissoes_servicos'],
    secrets: ['farmácia', 'remédio', 'vacina', 'injeção', 'cirurgia', 'curativo', 'termômetro', 'estetoscópio', 'dentista', 'enfermeiro', 'febre', 'gripe', 'gesso', 'clínica'],
    extras: ['hospital', 'médico', 'doutor', 'paciente', 'saúde', 'doença', 'dor', 'exame', 'consulta', 'receita', 'ambulância'],
  },
  {
    id: 'profissoes_servicos',
    vec: { trabalho: 10, social: 7, dinheiro: 5 },
    links: ['escola_estudo', 'saude_remedios', 'profissoes_obra', 'justica_seguranca'],
    secrets: ['cozinheiro', 'garçom', 'barbeiro', 'carteiro', 'jornalista', 'engenheiro', 'arquiteto', 'psicólogo', 'veterinário', 'padeiro', 'mecânico', 'escritório', 'reunião'],
    extras: ['trabalho', 'emprego', 'profissão', 'chefe', 'salário', 'empresa', 'cliente', 'funcionário', 'carreira'],
  },
  {
    id: 'profissoes_obra',
    vec: { trabalho: 10, casa: 6, lugar: 5 },
    links: ['ferramentas', 'profissoes_servicos', 'cidade_lugares'],
    secrets: ['pedreiro', 'eletricista', 'encanador', 'jardineiro', 'carpinteiro', 'tijolo', 'cimento', 'capacete', 'guindaste', 'fábrica'],
    extras: ['obra', 'construção', 'parede', 'prédio', 'casa', 'ferramenta', 'cimento', 'areia', 'trabalho'],
  },
  {
    id: 'justica_seguranca',
    vec: { trabalho: 9, lugar: 6, social: 7 },
    links: ['profissoes_servicos', 'cidade_lugares'],
    secrets: ['delegacia', 'prisão', 'algema', 'sirene', 'detetive', 'advogado', 'juiz', 'tribunal', 'ladrão', 'soldado', 'exército', 'cofre'],
    extras: ['polícia', 'policial', 'lei', 'justiça', 'crime', 'segurança', 'viatura', 'farda', 'guarda'],
  },
  {
    id: 'ciencia',
    vec: { tec: 8, trabalho: 9, natureza: 6 },
    links: ['espaco_cosmos', 'escola_estudo', 'saude_remedios'],
    secrets: ['cientista', 'laboratório', 'microscópio', 'átomo', 'ímã', 'bússola', 'física', 'química', 'fóssil'],
    extras: ['ciência', 'experimento', 'pesquisa', 'descoberta', 'energia', 'fórmula', 'dna', 'célula'],
  },

  // ---- CORPO HUMANO ----
  {
    id: 'corpo_partes',
    vec: { corpo: 10 },
    links: ['rosto_sentidos', 'saude_remedios', 'academia'],
    secrets: ['coração', 'cérebro', 'pulmão', 'sangue', 'osso', 'músculo', 'mão', 'dedo', 'pé', 'joelho', 'braço', 'perna', 'coluna', 'estômago', 'pele'],
    extras: ['corpo', 'vida', 'saúde', 'dor', 'força', 'veia', 'nervo', 'ombro', 'peito', 'costas'],
  },
  {
    id: 'rosto_sentidos',
    vec: { corpo: 10, social: 4 },
    links: ['corpo_partes', 'roupas_acessorios', 'saude_remedios'],
    secrets: ['olho', 'nariz', 'boca', 'dente', 'orelha', 'cabelo', 'barba', 'bigode', 'língua', 'lágrima', 'sorriso', 'beijo'],
    extras: ['rosto', 'cabeça', 'visão', 'audição', 'cheiro', 'voz', 'face', 'lábio', 'sobrancelha', 'olhar'],
  },

  // ---- ROUPAS & ACESSÓRIOS ----
  {
    id: 'roupas_basicas',
    vec: { roupa: 10, social: 3, dinheiro: 3 },
    links: ['roupas_frio', 'calcados', 'roupas_acessorios'],
    secrets: ['camiseta', 'calça', 'jeans', 'vestido', 'saia', 'bermuda', 'terno', 'gravata', 'uniforme', 'biquíni', 'sunga', 'meia'],
    extras: ['camisa', 'roupa', 'vestir', 'tecido', 'algodão', 'moda', 'estilo', 'cabide', 'loja', 'guarda-roupa'],
  },
  {
    id: 'roupas_frio',
    vec: { roupa: 10, clima: 6 },
    links: ['roupas_basicas', 'frio_gelo', 'roupas_acessorios'],
    secrets: ['jaqueta', 'casaco', 'moletom', 'cachecol', 'touca', 'luva', 'capa'],
    extras: ['frio', 'inverno', 'lã', 'roupa', 'agasalho', 'quente', 'manga', 'zíper', 'bolso'],
  },
  {
    id: 'calcados',
    vec: { roupa: 10, corpo: 5 },
    links: ['roupas_basicas', 'esportes_bola'],
    secrets: ['tênis', 'bota', 'sandália', 'chinelo', 'pantufa', 'cadarço', 'salto'],
    extras: ['sapato', 'calçado', 'pé', 'meia', 'sola', 'andar', 'couro', 'par', 'chuteira'],
  },
  {
    id: 'roupas_acessorios',
    vec: { roupa: 9, dinheiro: 6, social: 4 },
    links: ['roupas_basicas', 'rosto_sentidos', 'dinheiro_comercio'],
    secrets: ['chapéu', 'boné', 'cinto', 'bolsa', 'carteira', 'anel', 'aliança', 'colar', 'brinco', 'pulseira', 'diamante', 'ouro', 'guarda-chuva', 'batom'],
    extras: ['óculos', 'relógio', 'joia', 'acessório', 'moda', 'presente', 'prata', 'brilho', 'perfume', 'maquiagem'],
  },

  // ---- CIDADE, VIAGEM & DINHEIRO ----
  {
    id: 'cidade_lugares',
    vec: { lugar: 10, social: 6, dinheiro: 4 },
    links: ['viagem_turismo', 'dinheiro_comercio', 'transporte_publico'],
    secrets: ['shopping', 'supermercado', 'restaurante', 'igreja', 'praça', 'prédio', 'castelo', 'torre', 'cemitério', 'zoológico', 'feira', 'restaurante', 'hotel', 'fazenda'],
    extras: ['cidade', 'bairro', 'centro', 'rua', 'avenida', 'loja', 'mapa', 'endereço', 'país', 'brasil'],
  },
  {
    id: 'praia_mar',
    vec: { natureza: 10, clima: 8, lugar: 8, social: 6 },
    links: ['animais_marinhos', 'navegacao', 'viagem_turismo'],
    secrets: ['mar', 'oceano', 'areia', 'onda', 'concha', 'coqueiro', 'ilha', 'guarda-sol', 'bóia', 'piscina'],
    extras: ['praia', 'sol', 'verão', 'calor', 'água', 'litoral', 'férias', 'surf', 'protetor', 'bronzeado'],
  },
  {
    id: 'viagem_turismo',
    vec: { lugar: 9, transporte: 7, social: 6, tempo: 5 },
    links: ['aviacao', 'praia_mar', 'cidade_lugares', 'floresta_biomas'],
    secrets: ['férias', 'turismo', 'acampamento', 'barraca', 'mochila', 'mapa', 'fronteira', 'resort', 'pousada'],
    extras: ['viagem', 'viajar', 'hotel', 'mala', 'passaporte', 'destino', 'passeio', 'foto', 'aventura'],
  },
  {
    id: 'dinheiro_comercio',
    vec: { dinheiro: 10, trabalho: 6, lugar: 4 },
    links: ['cidade_lugares', 'roupas_acessorios', 'profissoes_servicos'],
    secrets: ['banco', 'moeda', 'cartão', 'pix', 'salário', 'boleto', 'loteria', 'prêmio', 'tesouro', 'imposto', 'mercado', 'cofre'],
    extras: ['dinheiro', 'real', 'dólar', 'conta', 'pagar', 'comprar', 'preço', 'riqueza', 'rico', 'troco', 'juros'],
  },

  // ---- FANTASIA, AVENTURA & MEDIEVAL ----
  {
    id: 'fantasia_medieval',
    vec: { fantasia: 10, arte: 5, lugar: 4 },
    links: ['monstros_fantasia', 'piratas_aventura', 'games_jogos'],
    secrets: ['escudo', 'armadura', 'cavaleiro', 'machado', 'lança', 'flecha', 'arco', 'coroa', 'trono', 'rainha', 'príncipe', 'princesa', 'castelo', 'magia', 'poção', 'varinha', 'mago', 'bruxa', 'fada'],
    extras: ['espada', 'rei', 'reino', 'medieval', 'batalha', 'guerra', 'feitiço', 'herói', 'forja', 'elmo', 'adaga'],
  },
  {
    id: 'monstros_fantasia',
    vec: { fantasia: 10, animal: 5, arte: 5 },
    links: ['fantasia_medieval', 'repteis_anfibios', 'games_jogos'],
    secrets: ['vampiro', 'lobisomem', 'zumbi', 'fantasma', 'esqueleto', 'múmia', 'gigante', 'unicórnio', 'sereia', 'fênix', 'anjo', 'demônio', 'alienígena', 'monstro'],
    extras: ['dragão', 'terror', 'medo', 'mito', 'lenda', 'criatura', 'fera', 'filme', 'rpg', 'halloween'],
  },
  {
    id: 'piratas_aventura',
    vec: { fantasia: 8, transporte: 6, natureza: 5, dinheiro: 5 },
    links: ['navegacao', 'fantasia_medieval', 'praia_mar'],
    secrets: ['pirata', 'tesouro', 'baú', 'canhão', 'ninja', 'samurai', 'viking', 'herói', 'vilão', 'labirinto', 'portal'],
    extras: ['aventura', 'mapa', 'ilha', 'navio', 'ouro', 'espada', 'batalha', 'missão', 'segredo'],
  },

  // ---- SOCIAL, EMOÇÕES, FESTAS & TEMPO ----
  {
    id: 'familia_pessoas',
    vec: { social: 10, casa: 5 },
    links: ['sentimentos', 'festas', 'escola_estudo'],
    secrets: ['família', 'bebê', 'criança', 'amigo', 'namorado', 'casamento', 'aliança', 'vizinho', 'casal', 'avô'],
    extras: ['pai', 'mãe', 'filho', 'irmão', 'pessoa', 'gente', 'amor', 'casa', 'amizade', 'abraço'],
  },
  {
    id: 'sentimentos',
    vec: { social: 10, corpo: 3 },
    links: ['familia_pessoas', 'festas', 'musica_show'],
    secrets: ['amor', 'saudade', 'alegria', 'tristeza', 'medo', 'coragem', 'paz', 'esperança', 'ciúme', 'vergonha', 'risada', 'abraço', 'segredo'],
    extras: ['emoção', 'sentimento', 'coração', 'felicidade', 'raiva', 'sorriso', 'choro', 'paixão', 'confiança'],
  },
  {
    id: 'festas',
    vec: { social: 10, arte: 6, comida: 5, tempo: 6 },
    links: ['musica_show', 'doces_sobremesas', 'bebidas_alcoolicas', 'calendario_tempo'],
    secrets: ['aniversário', 'carnaval', 'natal', 'páscoa', 'halloween', 'balada', 'presente', 'balão', 'fogos', 'fantasia', 'convite'],
    extras: ['festa', 'comemoração', 'bolo', 'vela', 'amigos', 'música', 'dança', 'feriado', 'alegria', 'brinde'],
  },
  {
    id: 'calendario_tempo',
    vec: { tempo: 10, social: 4, clima: 4 },
    links: ['festas', 'quarto_sono', 'espaco_cosmos'],
    secrets: ['calendário', 'ampulheta', 'cronômetro', 'agenda', 'feriado', 'domingo', 'sexta', 'noite', 'madrugada', 'amanhecer', 'futuro', 'passado', 'memória'],
    extras: ['relógio', 'tempo', 'hora', 'minuto', 'dia', 'semana', 'mês', 'ano', 'data', 'horário', 'manhã'],
  },
];

