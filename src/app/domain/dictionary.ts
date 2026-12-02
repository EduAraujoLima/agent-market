import { CatalogEntry, ListType, SectionId } from './model';
import { normalizeName } from './normalize';

export interface DictionaryEntry {
  name: string;
  section: SectionId;
  defaultType: ListType;
  basic: boolean;
}

// Compact source: [section, type, basic?, names...]. Names are pt-BR, singular.
type Group = [SectionId, ListType, boolean, string[]];

const GROUPS: Group[] = [
  ['mercearia', 'mercado', true, ['Arroz', 'Feijão', 'Açúcar', 'Café', 'Óleo de soja', 'Sal', 'Macarrão', 'Farinha de trigo', 'Molho de tomate']],
  ['mercearia', 'mercado', false, ['Farinha de mandioca', 'Fubá', 'Aveia', 'Biscoito', 'Bolacha recheada', 'Cereal matinal', 'Achocolatado', 'Maionese', 'Ketchup', 'Mostarda', 'Vinagre', 'Azeite', 'Milho verde', 'Ervilha', 'Atum em lata', 'Sardinha em lata', 'Extrato de tomate', 'Tempero pronto', 'Pimenta do reino', 'Orégano', 'Colorau', 'Caldo de galinha', 'Fermento em pó', 'Leite condensado', 'Creme de leite', 'Gelatina', 'Chocolate em barra', 'Geleia', 'Amendoim', 'Granola', 'Lentilha', 'Grão de bico', 'Farofa pronta', 'Adoçante']],
  ['padaria', 'mercado', true, ['Pão francês']],
  ['padaria', 'mercado', false, ['Pão de forma', 'Bolo', 'Torrada', 'Pão de queijo']],
  ['frios', 'mercado', true, ['Leite', 'Ovo', 'Manteiga', 'Queijo mussarela']],
  ['frios', 'mercado', false, ['Presunto', 'Requeijão', 'Iogurte', 'Margarina', 'Queijo minas', 'Queijo parmesão', 'Mortadela', 'Peito de peru', 'Cream cheese']],
  ['acougue', 'mercado', false, ['Frango', 'Carne moída', 'Peito de frango', 'Linguiça', 'Bacon', 'Bife', 'Filé de peixe', 'Salsicha', 'Costela', 'Coxa de frango']],
  ['bebidas', 'mercado', false, ['Água mineral', 'Refrigerante', 'Suco de caixinha', 'Cerveja', 'Vinho', 'Chá', 'Água de coco']],
  ['congelados', 'mercado', false, ['Pizza congelada', 'Hambúrguer', 'Lasanha congelada', 'Sorvete', 'Nugget', 'Batata frita congelada', 'Polpa de fruta']],
  ['limpeza', 'mercado', true, ['Detergente', 'Sabão em pó', 'Água sanitária', 'Amaciante', 'Desinfetante']],
  ['limpeza', 'mercado', false, ['Esponja de louça', 'Saco de lixo', 'Multiuso', 'Limpa vidro', 'Álcool 70%', 'Pano de chão', 'Vassoura', 'Rodo', 'Balde', 'Sabão em barra', 'Lustra móveis', 'Limpador de piso', 'Palha de aço', 'Luva de limpeza', 'Inseticida', 'Pano de prato', 'Desengordurante']],
  ['higiene', 'mercado', true, ['Papel higiênico', 'Sabonete', 'Shampoo', 'Pasta de dente', 'Desodorante', 'Condicionador']],
  ['higiene', 'mercado', false, ['Escova de dente', 'Fio dental', 'Enxaguante bucal', 'Absorvente', 'Algodão', 'Cotonete', 'Papel toalha', 'Guardanapo', 'Lenço de papel', 'Aparelho de barbear', 'Creme hidratante', 'Protetor solar', 'Fralda']],
  ['pet', 'mercado', false, ['Ração para cachorro', 'Ração para gato', 'Areia para gato', 'Petisco para cachorro']],
  ['hortifruti', 'feira', true, ['Tomate', 'Cebola', 'Alho', 'Banana', 'Batata', 'Cenoura', 'Alface', 'Maçã', 'Limão']],
  ['hortifruti', 'feira', false, ['Laranja', 'Mamão', 'Abacate', 'Melancia', 'Manga', 'Abacaxi', 'Uva', 'Morango', 'Pepino', 'Pimentão', 'Abobrinha', 'Chuchu', 'Couve', 'Brócolis', 'Repolho', 'Cheiro-verde', 'Coentro', 'Salsinha', 'Mandioca', 'Batata doce', 'Beterraba', 'Gengibre', 'Abóbora', 'Berinjela', 'Rúcula', 'Cebolinha', 'Maracujá']],
  ['higiene', 'farmacia', true, ['Dipirona', 'Paracetamol', 'Ibuprofeno', 'Band-aid', 'Soro fisiológico', 'Termômetro', 'Antisséptico', 'Gaze', 'Esparadrapo', 'Máscara descartável']],
  ['higiene', 'farmacia', false, ['Antialérgico', 'Pomada para assaduras', 'Repelente', 'Vitamina C', 'Pastilha para garganta', 'Sal de fruta', 'Água oxigenada', 'Álcool em gel', 'Curativo', 'Colírio', 'Antitérmico']],
  ['outros', 'casa', true, ['Lâmpada', 'Pilha', 'Fita adesiva', 'Extensão elétrica', 'Vela', 'Fósforo', 'Cola', 'Tesoura', 'Lanterna', 'Fita isolante']],
  ['outros', 'casa', false, ['Pilha recarregável', 'Filtro de café', 'Papel alumínio', 'Filme PVC', 'Pote de plástico', 'Pote hermético', 'Copo', 'Prato', 'Talher', 'Panela', 'Frigideira', 'Faca de cozinha', 'Escorredor de louça', 'Tábua de corte', 'Abridor de lata', 'Espátula', 'Concha', 'Colher de pau', 'Ralador', 'Peneira', 'Coador de café', 'Garrafa térmica', 'Cabide', 'Varal', 'Prendedor de roupa', 'Tapete', 'Lixeira', 'Toalha de banho', 'Toalha de rosto', 'Lençol', 'Travesseiro', 'Cobertor', 'Chuveiro', 'Fita dupla face', 'Chave de fenda', 'Martelo', 'Parafuso', 'Adaptador de tomada', 'Régua de tomadas']],
];

export const DICTIONARY: readonly DictionaryEntry[] = GROUPS.flatMap(([section, defaultType, basic, names]) =>
  names.map((name) => ({ name, section, defaultType, basic })),
);

const INDEX: ReadonlyMap<string, DictionaryEntry> = new Map(
  DICTIONARY.map((e) => [normalizeName(e.name), e]),
);

export function lookupDictionary(name: string): DictionaryEntry | undefined {
  const key = normalizeName(name);
  if (!key) return undefined;
  return INDEX.get(key) ?? (key.endsWith('s') ? INDEX.get(key.slice(0, -1)) : undefined);
}

/** Catalog (user history) wins over the built-in dictionary; unknown goes to "outros". */
export function inferSection(name: string, catalog: ReadonlyMap<string, CatalogEntry>): SectionId {
  return catalog.get(normalizeName(name))?.section ?? lookupDictionary(name)?.section ?? 'outros';
}
