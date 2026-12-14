/* ============================================================
   LIBERTARISM BAILE FUNK SIMULATOR
   Dados-base do jogo. Os arquivos .sub15 em src/ sobrescrevem
   estes valores em tempo de execução (modding-friendly).
   ============================================================ */

export const DATA = {
  versao: 1,

  jogo: {
    inicio: {
      dinheiro: 350,
      dia: 1,
      hora: 20,
      energia: 88,
      sede: 72,
      fome: 70,
      higiene: 82,
      social: 55,
      reputacao: 0,
      estiloBase: 12,
      ntc: 3
    },
    tempo: {
      segundosReaisPorHoraJogo: 24,
      horaAcordar: 8,
      autosaveSegundos: 60,
      maxDia: 999
    },
    necessidades: {
      energiaPorHora: 4.2,
      sedePorHora: 5.0,
      fomePorHora: 4.0,
      higienePorHora: 2.4,
      socialPorHora: 3.6
    },
    economia: {
      bicoMin: 70,
      bicoMax: 125,
      bicoMinutos: 90,
      bicoEnergia: 20,
      passagem: 30,
      pousada: 40,
      recompensaResenha: 0,
      ntc: {
        primeiraVisita: 5,
        dancar: 1,
        dancarCooldownSeg: 45,
        resenha: 8,
        amizade: 2,
        carroNovo: 3,
        limiteDiario: 40,
        porMinutoJogo: 0.22,
        porMinutoReal: 0.18,
        bonusStreakDia: 4,
        conversao: { ntcMinimo: 5, reaisPorNtc: 18, maxPorVez: 200 },
        marcoSegundos: 300
      },
      trabalhos: {
        distributor: {
          id: 'distribuidora', nome: 'Turno na Distribuidora', local: 'vila',
          descricao: 'Organize caixas, confira o estoque e carregue o caminhão. Puxado, mas paga no fim do turno.',
          pagamento: [95, 150], minutos: 180, energia: 26, sede: 18, reputacao: 1,
          xp: 1, icone: 'distribuidora', risco: 'Se chegar muito cansado, o turno rende menos.'
        },
        delivery: {
          id: 'entrega', nome: 'Entrega de Bebidas', local: 'qualquer',
          descricao: 'Aceite um pedido, busque na distribuidora e entregue no ponto marcado antes do tempo.',
          pagamento: [70, 130], minutos: 75, energia: 18, sede: 12, reputacao: 2,
          bonusTempo: 35, icone: 'entrega', entregasPorDia: 4
        },
        influencer: {
          id: 'influencer', nome: 'Conteúdo de Influencer', local: 'qualquer',
          descricao: 'Grave um story no baile, na resenha ou com o carro de som. Seguidores viram fama e dinheiro.',
          pagamento: [55, 220], minutos: 45, energia: 10, reputacao: 4,
          requisitoReputacao: 8, seguidoresBase: 4, icone: 'influencer', cooldownSeg: 180
        },
        adega: {
          id: 'adega', nome: 'Turno na Adega', local: 'qualquer',
          descricao: 'Organize geladeira, atenda balcão e feche caixa. Bom pra ganhar sem sair da cidade.',
          pagamento: [70, 120], minutos: 120, energia: 18, sede: 10, reputacao: 1,
          xp: 1, icone: 'adega'
        },
        montagem: {
          id: 'montagem', nome: 'Montagem de Som', local: 'qualquer',
          descricao: 'Ajude a montar caixas e cabos no baile. Paga bem e sobe a moral na cena.',
          pagamento: [90, 170], minutos: 150, energia: 24, sede: 16, reputacao: 3,
          xp: 2, icone: 'som'
        }
      }
    },
    estilo: {
      porReputacao: 0.06,
      porUpgradeSom: 3,
      porUpgradeNeon: 2
    },
    casaPropria: {
      preco: 15000,
      nome: 'Casa Própria na Vila',
      descricao: 'Sua casa de verdade. Dá pra descansar, guardar a resenha e receber a galera sem pagar pousada.'
    }
  },

  graficos: {
    padrao: 'medio',
    presets: {
      ultra: {
        rotulo: 'Ultra', renderScale: 1, pixelRatioCap: 2, shadows: 'high', shadowSize: 2048,
        antialias: true, drawDistance: 210, maxNpcs: 28, particles: 1, neonLights: true,
        fov: 76, fpsCap: 0, anisotropy: 8, autoQuality: true
      },
      alto: {
        rotulo: 'Alto', renderScale: 1, pixelRatioCap: 1.5, shadows: 'medium', shadowSize: 1024,
        antialias: true, drawDistance: 165, maxNpcs: 22, particles: 0.8, neonLights: true,
        fov: 76, fpsCap: 0, anisotropy: 4, autoQuality: true
      },
      medio: {
        rotulo: 'Médio', renderScale: 0.88, pixelRatioCap: 1.25, shadows: 'low', shadowSize: 512,
        antialias: false, drawDistance: 125, maxNpcs: 16, particles: 0.55, neonLights: true,
        fov: 76, fpsCap: 60, anisotropy: 2, autoQuality: true
      },
      baixo: {
        rotulo: 'Baixo', renderScale: 0.72, pixelRatioCap: 1, shadows: 'off', shadowSize: 0,
        antialias: false, drawDistance: 92, maxNpcs: 10, particles: 0.3, neonLights: false,
        fov: 74, fpsCap: 45, anisotropy: 1, autoQuality: true
      },
      batata: {
        rotulo: 'Batata', renderScale: 0.55, pixelRatioCap: 0.85, shadows: 'off', shadowSize: 0,
        antialias: false, drawDistance: 68, maxNpcs: 6, particles: 0.15, neonLights: false,
        fov: 72, fpsCap: 30, anisotropy: 1, autoQuality: false
      },
      minimo: {
        rotulo: 'Mínimo (low-end)', renderScale: 0.45, pixelRatioCap: 0.6, shadows: 'off', shadowSize: 0,
        antialias: false, drawDistance: 45, maxNpcs: 3, particles: 0, neonLights: false,
        fov: 70, fpsCap: 30, anisotropy: 1, autoQuality: false
      }
    }
  },

  audio: {
    volumes: { master: 0.8, music: 0.55, sfx: 0.8, ui: 0.6, ambient: 0.4 },
    procedural: true,
    bpm: { funk: 130, frevo: 146, casa: 124, menu: 118 },
    pastaMp3: 'audio',
    pastasAlternativas: ['audios'],
    maxTracks: 300,
    formatos: ['mp3', 'ogg', 'wav', 'm4a', 'aac', 'flac', 'opus', 'webm'],
    manifestos: ['audio/manifest.json', 'audios/manifest.json'],
    radios: [
      { id: 'radio-vila', nome: 'Rádio Vila Funk', genero: 'funk', url: '', code: '', procedural: 'funk', padrao: true },
      { id: 'radio-frevo', nome: 'Rádio Frevo Livre', genero: 'frevo', url: '', code: '', procedural: 'frevo', padrao: true },
      { id: 'radio-casa', nome: 'Rádio Resenha em Casa', genero: 'casa', url: '', code: '', procedural: 'casa', padrao: true }
    ],
    limites: {
      arquivoLocalMb: 90,
      importados: 200,
      cacheLocalMb: 4.5,
      tempoConexaoRadioSeg: 12,
      falhasAntesDeTrocar: 2
    }
  },

  jogador: {
    nomePadrao: 'MC Novato',
    altura: [1.66, 1.82],
    peles: ['#f2c9a0', '#d9a066', '#b97545', '#8d5524', '#5c3317', '#3b1f0f'],
    cabelos: ['#150f0c', '#2b1a12', '#4a2c1a', '#7a4a21', '#c98a3d', '#d9d9d9', '#8b1e3f', '#2456a6'],
    roupas: ['#ff2d95', '#7b2ff7', '#00e5ff', '#ffd166', '#38b000', '#ff5d5d', '#f8f0e3', '#242038'],
    estilos: ['camiseta', 'regata', 'jaqueta']
  },

  mulheres: [
    { id: 'ana', nome: 'Ana', personalidade: 'animada', gostos: ['funk', 'gin'], cabelo: 'cacheado', corCabelo: '#2b1a12', pele: '#8d5524', roupa: '#ff2d95', roupaTipo: 'cropped', altura: 1.66, musica: 'funk' },
    { id: 'bia', nome: 'Bia', personalidade: 'estilosa', gostos: ['neon', 'whisky'], cabelo: 'liso', corCabelo: '#150f0c', pele: '#f2c9a0', roupa: '#00e5ff', roupaTipo: 'vestido', altura: 1.72, musica: 'funk' },
    { id: 'carol', nome: 'Carol', personalidade: 'calma', gostos: ['frevo', 'cerveja'], cabelo: 'preso', corCabelo: '#4a2c1a', pele: '#b97545', roupa: '#ffd166', roupaTipo: 'macacao', altura: 1.63, musica: 'frevo' },
    { id: 'duda', nome: 'Duda', personalidade: 'brincalhona', gostos: ['funk', 'vodka'], cabelo: 'curto', corCabelo: '#7a4a21', pele: '#5c3317', roupa: '#38b000', roupaTipo: 'cropped', altura: 1.69, musica: 'funk' },
    { id: 'eva', nome: 'Eva', personalidade: 'dancarina', gostos: ['frevo', 'agua'], cabelo: 'trancas', corCabelo: '#150f0c', pele: '#3b1f0f', roupa: '#ff5d5d', roupaTipo: 'vestido', altura: 1.75, musica: 'frevo' },
    { id: 'gabi', nome: 'Gabi', personalidade: 'timida', gostos: ['funk', 'energetico'], cabelo: 'liso', corCabelo: '#c98a3d', pele: '#f2c9a0', roupa: '#7b2ff7', roupaTipo: 'macacao', altura: 1.61, musica: 'funk' },
    { id: 'isa', nome: 'Isa', personalidade: 'intelectual', gostos: ['frevo', 'whisky'], cabelo: 'cacheado', corCabelo: '#2b1a12', pele: '#d9a066', roupa: '#f8f0e3', roupaTipo: 'vestido', altura: 1.67, musica: 'frevo' },
    { id: 'juju', nome: 'Juju', personalidade: 'aventureira', gostos: ['funk', 'gin'], cabelo: 'preso', corCabelo: '#8b1e3f', pele: '#f2c9a0', roupa: '#ff2d95', roupaTipo: 'cropped', altura: 1.70, musica: 'funk' },
    { id: 'lari', nome: 'Lari', personalidade: 'estilosa', gostos: ['neon', 'vodka'], cabelo: 'liso', corCabelo: '#150f0c', pele: '#d9a066', roupa: '#00e5ff', roupaTipo: 'macacao', altura: 1.74, musica: 'funk' },
    { id: 'mari', nome: 'Mari', personalidade: 'animada', gostos: ['frevo', 'cerveja'], cabelo: 'cacheado', corCabelo: '#4a2c1a', pele: '#8d5524', roupa: '#ffd166', roupaTipo: 'vestido', altura: 1.65, musica: 'frevo' },
    { id: 'nanda', nome: 'Nanda', personalidade: 'calma', gostos: ['funk', 'agua'], cabelo: 'curto', corCabelo: '#2456a6', pele: '#b97545', roupa: '#38b000', roupaTipo: 'camiseta', altura: 1.68, musica: 'funk' },
    { id: 'rafa', nome: 'Rafa', personalidade: 'brincalhona', gostos: ['frevo', 'gin'], cabelo: 'trancas', corCabelo: '#150f0c', pele: '#5c3317', roupa: '#ff5d5d', roupaTipo: 'cropped', altura: 1.71, musica: 'frevo' },
    { id: 'sol', nome: 'Sol', personalidade: 'dancarina', gostos: ['funk', 'energetico'], cabelo: 'cacheado', corCabelo: '#c98a3d', pele: '#d9a066', roupa: '#ff2d95', roupaTipo: 'vestido', altura: 1.73, musica: 'funk' },
    { id: 'tati', nome: 'Tati', personalidade: 'estilosa', gostos: ['neon', 'whisky'], cabelo: 'preso', corCabelo: '#2b1a12', pele: '#f2c9a0', roupa: '#7b2ff7', roupaTipo: 'macacao', altura: 1.69, musica: 'funk' },
    { id: 'vi', nome: 'Vi', personalidade: 'timida', gostos: ['frevo', 'cerveja'], cabelo: 'liso', corCabelo: '#7a4a21', pele: '#d9a066', roupa: '#f8f0e3', roupaTipo: 'vestido', altura: 1.62, musica: 'frevo' },
    { id: 'yara', nome: 'Yara', personalidade: 'aventureira', gostos: ['funk', 'vodka'], cabelo: 'trancas', corCabelo: '#150f0c', pele: '#3b1f0f', roupa: '#ffd166', roupaTipo: 'cropped', altura: 1.76, musica: 'funk' },
    { id: 'nati', nome: 'Nati', personalidade: 'animada', gostos: ['frevo', 'gin'], cabelo: 'cacheado', corCabelo: '#8b1e3f', pele: '#8d5524', roupa: '#00e5ff', roupaTipo: 'vestido', altura: 1.64, musica: 'frevo' },
    { id: 'keka', nome: 'Keka', personalidade: 'brincalhona', gostos: ['neon', 'energetico'], cabelo: 'curto', corCabelo: '#2456a6', pele: '#b97545', roupa: '#ff2d95', roupaTipo: 'macacao', altura: 1.67, musica: 'funk' },
    { id: 'lola', nome: 'Lola', personalidade: 'dancarina', gostos: ['frevo', 'agua'], cabelo: 'liso', corCabelo: '#c98a3d', pele: '#f2c9a0', roupa: '#38b000', roupaTipo: 'vestido', altura: 1.70, musica: 'frevo' },
    { id: 'zara', nome: 'Zara', personalidade: 'intelectual', gostos: ['funk', 'whisky'], cabelo: 'preso', corCabelo: '#150f0c', pele: '#5c3317', roupa: '#f8f0e3', roupaTipo: 'macacao', altura: 1.72, musica: 'funk' },
    { id: 'nina', nome: 'Nina', apelido: 'Ex', personalidade: 'atrevida', gostos: ['funk', 'gin_rosa'], cabelo: 'cacheado', corCabelo: '#8b1e3f', pele: '#d9a066', roupa: '#ff2d95', roupaTipo: 'vestido', altura: 1.70, musica: 'funk', ex: true }
  ],

  homens: [
    { id: 'beto', nome: 'Beto', cabelo: 'curto', corCabelo: '#150f0c', pele: '#8d5524', roupa: '#242038' },
    { id: 'caio', nome: 'Caio', cabelo: 'cacheado', corCabelo: '#4a2c1a', pele: '#d9a066', roupa: '#38b000' },
    { id: 'deco', nome: 'Deco', cabelo: 'preso', corCabelo: '#2b1a12', pele: '#5c3317', roupa: '#ffd166' },
    { id: 'fael', nome: 'Fael', cabelo: 'curto', corCabelo: '#7a4a21', pele: '#f2c9a0', roupa: '#7b2ff7' },
    { id: 'gu', nome: 'Gu', cabelo: 'cacheado', corCabelo: '#150f0c', pele: '#b97545', roupa: '#00e5ff' },
    { id: 'jota', nome: 'Jota', cabelo: 'curto', corCabelo: '#2b1a12', pele: '#8d5524', roupa: '#ff5d5d' },
    { id: 'leo', nome: 'Léo', cabelo: 'preso', corCabelo: '#c98a3d', pele: '#d9a066', roupa: '#ff2d95' },
    { id: 'neco', nome: 'Neco', cabelo: 'cacheado', corCabelo: '#4a2c1a', pele: '#3b1f0f', roupa: '#f8f0e3' }
  ],

  carros: [
    {
      id: 'foguetinho', nome: 'Foguetinho', tipo: 'hatch', preco: 0, inicial: true,
      cor: '#e63946', cor2: '#8d1b25', neon: '#ff2d95', som: 1, estilo: 5, velocidade: 1.0,
      speakers: 2, descricao: 'O clássico de quem tá começando. Cabe a resenha e o som.'
    },
    {
      id: 'trovao2000', nome: 'Trovão 2000', tipo: 'sedan', preco: 4200,
      cor: '#146c94', cor2: '#0c3f57', neon: '#00e5ff', som: 2, estilo: 10, velocidade: 1.15,
      speakers: 4, descricao: 'Sedan macio, porta-malas grande e grave que atravessa a rua.'
    },
    {
      id: 'mangueirao', nome: 'Mangueirão', tipo: 'pickup', preco: 8000,
      cor: '#38b000', cor2: '#1c5c00', neon: '#ffd166', som: 3, estilo: 13, velocidade: 1.05,
      speakers: 6, descricao: 'Caçamba, caixa de som e cadeira pra galera. Resenha móvel.'
    },
    {
      id: 'coracaoneon', nome: 'Coração de Neon', tipo: 'coupe', preco: 13000,
      cor: '#7b2ff7', cor2: '#38146e', neon: '#ff2d95', som: 3, estilo: 18, velocidade: 1.3,
      speakers: 4, descricao: 'Baixo, brilhante e impossível de ignorar no semáforo.'
    },
    {
      id: 'subgrave', nome: 'Subgrave', tipo: 'van', preco: 18000,
      cor: '#242038', cor2: '#100e1c', neon: '#00e5ff', som: 5, estilo: 20, velocidade: 0.95,
      speakers: 10, descricao: 'Uma parede de graves com rodas. Feita pra resenha em casa.'
    },
    {
      id: 'pancadaogt', nome: 'Pancadão GT', tipo: 'sport', preco: 24000,
      cor: '#ff2d95', cor2: '#7a0c46', neon: '#ffd166', som: 4, estilo: 26, velocidade: 1.55,
      speakers: 6, descricao: 'Aerofólio, neon e um som que combina com a velocidade.'
    },
    {
      id: 'lajerover', nome: 'Laje Rover', tipo: 'suv', preco: 32000,
      cor: '#f8f0e3', cor2: '#b9ab94', neon: '#7b2ff7', som: 5, estilo: 30, velocidade: 1.2,
      speakers: 8, descricao: 'Alta, imponente, com teto de som e presença de outro nível.'
    },
    {
      id: 'auroraturbo', nome: 'Aurora Turbo', tipo: 'sport', preco: 45000,
      cor: '#ffd166', cor2: '#a87900', neon: '#ffffff', som: 6, estilo: 38, velocidade: 1.7,
      speakers: 8, descricao: 'O topo da garagem. Chega no baile e a pista inteira olha.'
    },
    {
      id: 'golquadrado', nome: 'Gol Quadrado Pancadão', tipo: 'hatch', preco: 6500,
      cor: '#f4f4f4', cor2: '#9d9d9d', neon: '#00e5ff', som: 3, estilo: 14, velocidade: 1.08,
      speakers: 6, descricao: 'Quadradinho, clássico brasileiro. Porta-mala cheio de grave.'
    },
    {
      id: 'unomille', nome: 'Uno Mille do Grave', tipo: 'hatch', preco: 5200,
      cor: '#d62828', cor2: '#7a1414', neon: '#ffd166', som: 2, estilo: 11, velocidade: 1.0,
      speakers: 4, descricao: 'Pequeno, quadrado e valente. O som faz parecer maior.'
    },
    {
      id: 'saveiro', nome: 'Saveiro Paredão', tipo: 'pickup', preco: 12500,
      cor: '#1d3557', cor2: '#0f1d30', neon: '#39ff88', som: 4, estilo: 17, velocidade: 1.1,
      speakers: 8, descricao: 'Caçamba de som. Quadrada, baixa e pronta pro baile.'
    },
    {
      id: 'kadett', nome: 'Kadett Turbão', tipo: 'sedan', preco: 9800,
      cor: '#6c757d', cor2: '#3f454b', neon: '#ff2d95', som: 3, estilo: 15, velocidade: 1.22,
      speakers: 6, descricao: 'Sedan quadrado old school, ronco bonito e mala de som.'
    },
    {
      id: 'parati', nome: 'Parati do Baile', tipo: 'van', preco: 15000,
      cor: '#2a9d8f', cor2: '#175852', neon: '#ffd166', som: 5, estilo: 19, velocidade: 1.0,
      speakers: 10, descricao: 'Perua quadrada com parede de caixa. Leva a turma toda.'
    },
    {
      id: 'chevette', nome: 'Chevette Tubarão', tipo: 'sedan', preco: 7600,
      cor: '#c9a227', cor2: '#6f5812', neon: '#00e5ff', som: 2, estilo: 12, velocidade: 1.12,
      speakers: 4, descricao: 'Quadrado, baixo e clássico. O grave bate no asfalto.'
    },
    {
      id: 'opala', nome: 'Opala Comodão', tipo: 'sedan', preco: 22000,
      cor: '#111111', cor2: '#3a3a3a', neon: '#ff2d95', som: 4, estilo: 24, velocidade: 1.18,
      speakers: 8, descricao: 'Grandão, quadrado e pesado. Presença de respeito.'
    }
  ],

  itens: [
    /* ---------------- Gins ---------------- */
    { id: 'gin_classico', nome: 'Gin Clássico', categoria: 'bebida', subcategoria: 'gin', mistura: 'espirito', sabor: 'clássico', preco: 10, glass: true, unidade: 'dose', teor: 1.0, estilo: 0, descricao: 'Gin clássico com zimbro. Sede +8, alegria +18.', efeitos: { sede: 8, social: 6, energia: -4, alegria: 18 } },
    { id: 'gin_rosa', nome: 'Gin Rosa', categoria: 'bebida', subcategoria: 'gin', mistura: 'espirito', sabor: 'rosa', preco: 14, glass: true, unidade: 'dose', teor: 1.1, estilo: 1, descricao: 'Gin rosa, delicado e aromático. Social +8.', efeitos: { sede: 8, social: 8, energia: -4, alegria: 20 } },
    { id: 'gin_citrico', nome: 'Gin Cítrico', categoria: 'bebida', subcategoria: 'gin', mistura: 'espirito', sabor: 'cítrico', preco: 14, glass: true, unidade: 'dose', teor: 1.05, estilo: 1, descricao: 'Gin cítrico, refrescante. Energia +2.', efeitos: { sede: 9, social: 6, energia: 2, alegria: 19 } },
    { id: 'gin_frutado', nome: 'Gin Frutado', categoria: 'bebida', subcategoria: 'gin', mistura: 'espirito', sabor: 'frutado', preco: 16, glass: true, unidade: 'dose', teor: 1.1, estilo: 1, descricao: 'Gin frutado, doce na medida. Sede +10.', efeitos: { sede: 10, social: 7, energia: -3, alegria: 22 } },
    { id: 'gin_melancia', nome: 'Gin Melancia', categoria: 'bebida', subcategoria: 'gin', mistura: 'espirito', sabor: 'melancia', preco: 18, glass: true, unidade: 'dose', teor: 1.0, estilo: 2, descricao: 'Gin de melancia, a cara do verão. Sede +12.', efeitos: { sede: 12, social: 7, energia: -2, alegria: 20 } },
    { id: 'gin_premium', nome: 'Gin Premium', categoria: 'bebida', subcategoria: 'gin', mistura: 'espirito', sabor: 'premium', preco: 28, glass: true, unidade: 'dose', teor: 1.4, estilo: 3, descricao: 'Gin premium, para brindar em grande estilo.', efeitos: { sede: 10, social: 10, energia: -5, alegria: 28 } },
    { id: 'whisky', nome: 'Whisky', categoria: 'bebida', subcategoria: 'whisky', mistura: 'espirito', sabor: 'defumado', preco: 35, glass: true, unidade: 'dose', teor: 1.5, estilo: 1, descricao: 'Dose premium, defumada. Sede +9, alegria +22.', efeitos: { sede: 9, social: 8, energia: -5, alegria: 22 } },
    { id: 'vodka', nome: 'Vodka', categoria: 'bebida', subcategoria: 'vodka', mistura: 'espirito', sabor: 'neutro', preco: 14, glass: true, unidade: 'dose', teor: 1.3, estilo: 0, descricao: 'Dose de vodka. Sede +8, alegria +16.', efeitos: { sede: 8, social: 5, energia: -4, alegria: 16 } },
    { id: 'combo_vodka', nome: 'Combo Vodka + Energético', categoria: 'bebida', subcategoria: 'combo', mistura: 'pronto', preco: 25, glass: false, unidade: 'combo', teor: 1.2, estilo: 1, descricao: 'Vodka, energético e gelo. Serve a resenha toda.', efeitos: { sede: 20, social: 12, energia: 5, alegria: 28 } },
    { id: 'cerveja', nome: 'Cerveja', categoria: 'bebida', subcategoria: 'cerveja', mistura: 'pronto', preco: 6, glass: true, unidade: 'lata', teor: 0.5, estilo: 0, descricao: 'Lata gelada. Sede +10.', efeitos: { sede: 10, social: 3, alegria: 8 } },
    { id: 'agua', nome: 'Água', categoria: 'bebida', subcategoria: 'agua', mistura: 'pronto', preco: 5, glass: false, unidade: 'garrafa', teor: 0, descricao: 'Hidratação de verdade. Sede +30.', efeitos: { sede: 30, energia: 2, alegria: 1 } },

    /* ------------- Energéticos ------------- */
    { id: 'energ_trad', nome: 'Energético Tradicional', categoria: 'bebida', subcategoria: 'energetico', mistura: 'mixer', sabor: 'tradicional', preco: 8, glass: false, unidade: 'lata', teor: 0, descricao: 'Sede +12 e energia +9.', efeitos: { sede: 12, energia: 9, social: 2, alegria: 4 } },
    { id: 'energ_uva', nome: 'Energético de Uva', categoria: 'bebida', subcategoria: 'energetico', mistura: 'mixer', sabor: 'uva', preco: 9, glass: false, unidade: 'lata', teor: 0, descricao: 'Sabor uva, energia +8.', efeitos: { sede: 12, energia: 8, social: 2, alegria: 5 } },
    { id: 'energ_melancia', nome: 'Energético de Melancia', categoria: 'bebida', subcategoria: 'energetico', mistura: 'mixer', sabor: 'melancia', preco: 9, glass: false, unidade: 'lata', teor: 0, descricao: 'Sabor melancia, refrescante.', efeitos: { sede: 14, energia: 7, social: 2, alegria: 6 } },
    { id: 'energ_acai', nome: 'Energético de Açaí', categoria: 'bebida', subcategoria: 'energetico', mistura: 'mixer', sabor: 'açaí', preco: 10, glass: false, unidade: 'lata', teor: 0, descricao: 'Sabor açaí, energia +10.', efeitos: { sede: 12, energia: 10, fome: 3, alegria: 5 } },
    { id: 'energ_manga', nome: 'Energético de Manga', categoria: 'bebida', subcategoria: 'energetico', mistura: 'mixer', sabor: 'manga', preco: 10, glass: false, unidade: 'lata', teor: 0, descricao: 'Sabor manga, tropical.', efeitos: { sede: 13, energia: 8, social: 3, alegria: 7 } },
    { id: 'energ_limao', nome: 'Energético de Limão', categoria: 'bebida', subcategoria: 'energetico', mistura: 'mixer', sabor: 'limão', preco: 9, glass: false, unidade: 'lata', teor: 0, descricao: 'Sabor limão, cítrico e gelado.', efeitos: { sede: 14, energia: 8, alegria: 5 } },

    /* ---------------- Sucos ---------------- */
    { id: 'suco_laranja', nome: 'Suco de Laranja', categoria: 'bebida', subcategoria: 'suco', mistura: 'mixer', sabor: 'laranja', preco: 7, glass: false, unidade: 'garrafa', teor: 0, descricao: 'Sede +18, fome +3.', efeitos: { sede: 18, fome: 3, energia: 2, alegria: 3 } },
    { id: 'suco_maracuja', nome: 'Suco de Maracujá', categoria: 'bebida', subcategoria: 'suco', mistura: 'mixer', sabor: 'maracujá', preco: 8, glass: false, unidade: 'garrafa', teor: 0, descricao: 'Sede +17, social +2.', efeitos: { sede: 17, social: 2, energia: 2, alegria: 4 } },
    { id: 'suco_abacaxi', nome: 'Suco de Abacaxi', categoria: 'bebida', subcategoria: 'suco', mistura: 'mixer', sabor: 'abacaxi', preco: 8, glass: false, unidade: 'garrafa', teor: 0, descricao: 'Sede +18, energia +3.', efeitos: { sede: 18, energia: 3, alegria: 4 } },
    { id: 'suco_uva', nome: 'Suco de Uva', categoria: 'bebida', subcategoria: 'suco', mistura: 'mixer', sabor: 'uva', preco: 8, glass: false, unidade: 'garrafa', teor: 0, descricao: 'Sede +16, fome +4.', efeitos: { sede: 16, fome: 4, alegria: 5 } },
    { id: 'suco_acerola', nome: 'Suco de Acerola', categoria: 'bebida', subcategoria: 'suco', mistura: 'mixer', sabor: 'acerola', preco: 9, glass: false, unidade: 'garrafa', teor: 0, descricao: 'Sede +17, energia +4.', efeitos: { sede: 17, energia: 4, alegria: 4 } },

    /* ------------- Gelo saborizado ------------- */
    { id: 'gelo_limao', nome: 'Gelo de Limão', categoria: 'bebida', subcategoria: 'gelo', mistura: 'gelo', sabor: 'limão', cor: '#d9f99d', preco: 5, glass: false, unidade: 'pacote', teor: 0, descricao: 'Gelo sabor limão, dá um up cítrico no drink.', efeitos: { sede: 3, alegria: 2 } },
    { id: 'gelo_morango', nome: 'Gelo de Morango', categoria: 'bebida', subcategoria: 'gelo', mistura: 'gelo', sabor: 'morango', cor: '#fecdd3', preco: 5, glass: false, unidade: 'pacote', teor: 0, descricao: 'Gelo sabor morango, doce e colorido.', efeitos: { sede: 3, social: 2, alegria: 3 } },
    { id: 'gelo_uva', nome: 'Gelo de Uva', categoria: 'bebida', subcategoria: 'gelo', mistura: 'gelo', sabor: 'uva', cor: '#ddd6fe', preco: 5, glass: false, unidade: 'pacote', teor: 0, descricao: 'Gelo sabor uva, roxo de verdade.', efeitos: { sede: 3, alegria: 3 } },
    { id: 'gelo_coco', nome: 'Gelo de Coco', categoria: 'bebida', subcategoria: 'gelo', mistura: 'gelo', sabor: 'coco', cor: '#f8fafc', preco: 5, glass: false, unidade: 'pacote', teor: 0, descricao: 'Gelo sabor coco, cremoso na medida.', efeitos: { sede: 4, fome: 2, alegria: 3 } },
    { id: 'gelo_azul', nome: 'Gelo Colorido Azul', categoria: 'bebida', subcategoria: 'gelo', mistura: 'gelo', sabor: 'azul', cor: '#7dd3fc', preco: 6, glass: false, unidade: 'pacote', teor: 0, descricao: 'Gelo azul que deixa o copo digno de foto.', efeitos: { sede: 3, social: 3, alegria: 4 } },

    /* ---------------- Coquetéis prontos ---------------- */
    { id: 'gin_tonica', nome: 'Gin Tônica', categoria: 'bebida', subcategoria: 'coquetel', mistura: 'pronto', sabor: 'tônica', preco: 18, glass: true, unidade: 'copo', teor: 1.0, estilo: 2, descricao: 'Gin, tônica, limão e gelo. O clássico.', efeitos: { sede: 18, social: 10, energia: -2, alegria: 24 } },
    { id: 'coquetel_solar', nome: 'Coquetel Solar', categoria: 'bebida', subcategoria: 'coquetel', mistura: 'pronto', sabor: 'tropical', preco: 22, glass: true, unidade: 'copo', teor: 1.0, estilo: 3, descricao: 'Gin, suco de laranja e gelo de morango.', efeitos: { sede: 22, social: 12, energia: 2, alegria: 28 } },
    { id: 'coquetel_neon', nome: 'Coquetel Neon', categoria: 'bebida', subcategoria: 'coquetel', mistura: 'pronto', sabor: 'neon', preco: 26, glass: true, unidade: 'copo', teor: 1.2, estilo: 5, descricao: 'Vodka, energético de uva e gelo azul.', efeitos: { sede: 20, social: 14, energia: 4, alegria: 30 } },
    { id: 'frevo_fizz', nome: 'Frevo Fizz', categoria: 'bebida', subcategoria: 'coquetel', mistura: 'pronto', sabor: 'cítrico', preco: 20, glass: true, unidade: 'copo', teor: 0.8, estilo: 3, descricao: 'Gin cítrico, suco de maracujá e gelo de limão.', efeitos: { sede: 21, social: 13, energia: 1, alegria: 26 } },

    /* ---------------- Comida ---------------- */
    { id: 'copos', nome: 'Copos descartáveis', categoria: 'item', subcategoria: 'utilidade', preco: 6, unidade: 'pacote', descricao: 'Resenha organizada é outra coisa.', efeitos: {} },
    { id: 'salgado', nome: 'Salgado', categoria: 'comida', subcategoria: 'lanche', preco: 8, unidade: 'unidade', descricao: 'Fome +18.', efeitos: { fome: 18, alegria: 4 } },
    { id: 'acai', nome: 'Açaí', categoria: 'comida', subcategoria: 'refeicao', preco: 14, unidade: 'pote', descricao: 'Fome +26 e energia +6.', efeitos: { fome: 26, energia: 6, alegria: 6 } },
    { id: 'churrasco', nome: 'Churrasco', categoria: 'comida', subcategoria: 'refeicao', preco: 30, unidade: 'porção', descricao: 'Fome +45, social +8.', efeitos: { fome: 45, social: 8, alegria: 10 } },

    /* ---------------- Itens de estilo ---------------- */
    { id: 'sombrinha', nome: 'Sombrinha de Frevo', categoria: 'item', subcategoria: 'frevo', preco: 18, unidade: 'unidade', estilo: 2, atende: ['sombrinha'], descricao: 'Obrigatória nos bailes de frevo. Estilo +2.', efeitos: {} },
    { id: 'oculos_neon', nome: 'Óculos Neon', categoria: 'item', subcategoria: 'visual', preco: 45, unidade: 'unidade', estilo: 8, descricao: 'Estilo +8. Visual obrigatório no Baile Neon.', efeitos: {} },
    { id: 'camisa_estampada', nome: 'Camisa Estampada', categoria: 'item', subcategoria: 'visual', preco: 60, unidade: 'unidade', estilo: 10, descricao: 'Estilo +10. A camisa que carrega o look.', efeitos: {} },
    { id: 'perfume', nome: 'Perfume', categoria: 'item', subcategoria: 'visual', preco: 35, unidade: 'frasco', estilo: 5, descricao: 'Estilo +5. Presença que se sente.', efeitos: {} },

    /* ------- Exclusivos NTC (Notoriety Coin) ------- */
    { id: 'oculos_holografico', nome: 'Óculos Holográfico', categoria: 'premium', subcategoria: 'visual', precoNtc: 8, unidade: 'unidade', estilo: 12, descricao: 'Exclusivo NTC. Estilo +12.', efeitos: {} },
    { id: 'camisa_aurora', nome: 'Camisa Aurora', categoria: 'premium', subcategoria: 'visual', precoNtc: 10, unidade: 'unidade', estilo: 14, descricao: 'Exclusiva NTC. Estilo +14.', efeitos: {} },
    { id: 'sombrinha_lendaria', nome: 'Sombrinha Lendária', categoria: 'premium', subcategoria: 'frevo', precoNtc: 6, unidade: 'unidade', estilo: 6, atende: ['sombrinha'], descricao: 'Exclusiva NTC. Conta como sombrinha e dá Estilo +6.', efeitos: {} },
    { id: 'corrente_ntc', nome: 'Corrente Notoriety', categoria: 'premium', subcategoria: 'visual', precoNtc: 15, unidade: 'unidade', estilo: 18, descricao: 'Exclusiva NTC. Estilo +18.', efeitos: {} },
    { id: 'tema_casa_neon', nome: 'Tema Neon da Casa', categoria: 'premium', subcategoria: 'casa', precoNtc: 12, unidade: 'tema', estilo: 4, temaCasa: true, descricao: 'Exclusivo NTC. Deixa a resenha da casa mais bonita.', efeitos: {} },
    { id: 'letreiro_personalizado', nome: 'Letreiro Personalizado', categoria: 'premium', subcategoria: 'casa', precoNtc: 9, unidade: 'item', estilo: 4, temaCasa: true, descricao: 'Exclusivo NTC. Um letreiro seu na área da resenha.', efeitos: {} }
  ],

  upgrades: [
    { id: 'som', nome: 'Som do Carro', descricao: 'Mais caixas, mais grave, resenha melhor.', max: 4, precos: [1200, 2800, 6000, 12000], stats: 'som' },
    { id: 'neon', nome: 'Kit Neon', descricao: 'Under glow, fitas de LED e letreiro no carro.', max: 4, precos: [700, 1800, 4000, 8500], stats: 'neon' },
    { id: 'casa', nome: 'Área de Resenha', descricao: 'Aumenta a capacidade de convidados da casa.', max: 3, precos: [1500, 4000, 9000], stats: 'casa' }
  ],

  cidades: [
    {
      id: 'vila', nome: 'Vila Aurora', offset: [0, 0, 0], tema: 'vila',
      descricao: 'Bairro de casas coloridas, praça e o baile que nunca dorme.',
      layout: 'quarteirao', landmark: 'praca', clima: 'quente', soundCars: 3,
      cores: { ceuDia: '#ffd3a5', ceuNoite: '#1b1235', chao: 'grama', calcada: 'calcada', predio: '#f4a261', predio2: '#2a9d8f', neon: '#ff2d95' },
      venues: ['laje', 'ladeira'], casa: true, loja: true, garagem: true, pousada: false,
      spawn: { x: -30, z: -8 }, carSpot: { x: -30, z: -15 }
    },
    {
      id: 'praia', nome: 'Praia do Sol', offset: [500, 0, 0], tema: 'praia',
      descricao: 'Orla, coqueiros e frevo até o sol nascer.',
      layout: 'orla', landmark: 'pier', clima: 'tropical', soundCars: 2,
      cores: { ceuDia: '#ffe29a', ceuNoite: '#102a43', chao: 'areia', calcada: 'madeira', predio: '#ffb703', predio2: '#219ebc', neon: '#00e5ff' },
      venues: ['tubarao', 'orla'], casa: false, loja: true, garagem: false, pousada: true,
      spawn: { x: 0, z: 14 }, carSpot: { x: 0, z: 20 }
    },
    {
      id: 'neon', nome: 'Centro Neon', offset: [1000, 0, 0], tema: 'neon',
      descricao: 'Prédios, letreiros e a pista mais exigente do circuito.',
      layout: 'grade', landmark: 'arranhaceu', clima: 'festa', soundCars: 4,
      cores: { ceuDia: '#b8c0ff', ceuNoite: '#0b0618', chao: 'concreto', calcada: 'calcada', predio: '#3a0ca3', predio2: '#7209b7', neon: '#00e5ff' },
      venues: ['neon'], casa: false, loja: true, garagem: false, pousada: true,
      spawn: { x: 0, z: 22 }, carSpot: { x: 0, z: 28 }
    },
    {
      id: 'serra', nome: 'Serra Verde', offset: [1500, 0, 0], tema: 'serra',
      descricao: 'Ar puro, ladeiras e o frevo que desce a serra.',
      layout: 'encosta', landmark: 'mirante', clima: 'frio', soundCars: 2,
      cores: { ceuDia: '#c7f9cc', ceuNoite: '#101d16', chao: 'grama', calcada: 'madeira', predio: '#6a994e', predio2: '#a7c957', neon: '#ffd166' },
      venues: ['serra'], casa: false, loja: true, garagem: false, pousada: true,
      spawn: { x: 0, z: 14 }, carSpot: { x: 0, z: 20 }
    }
  ],

  venues: [
    {
      id: 'laje', nome: 'Baile da Laje', tipo: 'funk', cidade: 'vila',
      subtitulo: 'O clássico da Vila', cor: '#ff2d95', cor2: '#7b2ff7',
      entrada: 0, estiloMin: 12, abre: 22, fecha: 5, proibidoVidro: true,
      requer: [], npcs: 10, reputacao: 4, social: 12, bpm: 130,
      bonus: 'Entrada gratuita, pista lotada e muito funk.',
      descricao: 'Caixas de som na calçada, neon na fachada e a galera dançando até o sol raiar.'
    },
    {
      id: 'ladeira', nome: 'Frevo da Ladeira', tipo: 'frevo', cidade: 'vila',
      subtitulo: 'Sombrinha na mão', cor: '#ffd166', cor2: '#ff5d5d',
      entrada: 10, estiloMin: 15, abre: 20, fecha: 2, proibidoVidro: false,
      requer: ['sombrinha'], npcs: 9, reputacao: 6, social: 14, bpm: 146,
      bonus: 'Frevo, metais e passos que rendem reputação.',
      descricao: 'Uma ladeira inteira dançando frevo ao som da banda ao vivo.'
    },
    {
      id: 'tubarao', nome: 'Baile do Tubarão', tipo: 'funk', cidade: 'praia',
      subtitulo: 'Grave na orla', cor: '#00e5ff', cor2: '#219ebc',
      entrada: 25, estiloMin: 30, abre: 23, fecha: 5, proibidoVidro: true,
      requer: [], npcs: 12, reputacao: 8, social: 16, bpm: 128,
      bonus: 'Público exigente, som pesado e vista para o mar.',
      descricao: 'O baile da orla, com paredão de som virado para o mar.'
    },
    {
      id: 'orla', nome: 'Frevo da Orla', tipo: 'frevo', cidade: 'praia',
      subtitulo: 'Sol, mar e sombrinha', cor: '#ffb703', cor2: '#fb8500',
      entrada: 15, estiloMin: 20, abre: 19, fecha: 1, proibidoVidro: false,
      requer: ['sombrinha'], npcs: 10, reputacao: 7, social: 15, bpm: 148,
      bonus: 'Frevo na areia, brisa e estilo leve.',
      descricao: 'Uma roda de frevo na areia, com sombrinhas coloridas contra o pôr do sol.'
    },
    {
      id: 'neon', nome: 'Baile Neon', tipo: 'funk', cidade: 'neon',
      subtitulo: 'A pista mais exigente', cor: '#00e5ff', cor2: '#ff2d95',
      entrada: 60, estiloMin: 50, abre: 23, fecha: 6, proibidoVidro: true,
      requer: ['oculos_neon'], npcs: 14, reputacao: 12, social: 18, bpm: 132,
      bonus: 'A elite do estilo. Entrar já é conquista.',
      descricao: 'Luzes sincronizadas, LED por todo lado e um público que entende de visual.'
    },
    {
      id: 'serra', nome: 'Frevo da Serra', tipo: 'frevo', cidade: 'serra',
      subtitulo: 'Tradição que desce a ladeira', cor: '#ffd166', cor2: '#6a994e',
      entrada: 20, estiloMin: 25, abre: 20, fecha: 3, proibidoVidro: false,
      requer: ['sombrinha'], npcs: 11, reputacao: 9, social: 15, bpm: 144,
      bonus: 'Respeito pela tradição e muita energia.',
      descricao: 'Banda de frevo, comida de rua e a serra inteira dançando.'
    }
  ],

  casa: {
    nome: 'Casa da Vila',
    capacidadeBase: 4,
    capacidadePorUpgrade: 2,
    upgradeMax: 3,
    descricao: 'Sua casa. Cama, geladeira, chuveiro e um quintal pronto para a resenha.'
  },

  paletas: {
    funk: { primaria: '#ff2d95', secundaria: '#7b2ff7', destaque: '#00e5ff', escura: '#120a1f', clara: '#fff3fb' },
    frevo: { primaria: '#ffd166', secundaria: '#ff5d5d', destaque: '#38b000', escura: '#20160a', clara: '#fff8e7' },
    neon: { primaria: '#00e5ff', secundaria: '#ff2d95', destaque: '#c7f9cc', escura: '#08040f', clara: '#f2fdff' },
    vila: { primaria: '#ff9f1c', secundaria: '#2ec4b6', destaque: '#e71d36', escura: '#1b1235', clara: '#fff4e6' },
    praia: { primaria: '#219ebc', secundaria: '#ffb703', destaque: '#fb8500', escura: '#102a43', clara: '#fffbea' },
    serra: { primaria: '#6a994e', secundaria: '#ffd166', destaque: '#bc4749', escura: '#101d16', clara: '#f6ffe9' }
  }
};

export const SAVE_VERSION = 1;
