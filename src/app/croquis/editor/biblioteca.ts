import { Injectable, signal } from '@angular/core';
import { KIND_LABELS, type CroquiProps, type FeatureKind } from './map/styles';

/**
 * Biblioteca de objetos do croqui: modelos (ícones, linhas, polígonos...) para criar objetos
 * iguais em qualquer croqui. Ela nasce da pasta ICONES dos KMZ do My Maps e fica gravada no
 * Firebase (o app passa onde gravar; ver ArmazenamentoBiblioteca).
 */

/** Estilo de um item: as propriedades do objeto do croqui, sem o tipo e sem o nome. */
export type PropsItem = Partial<Omit<CroquiProps, 'kind' | 'name'>>;

export interface ItemBiblioteca {
  id: string;
  nome: string;
  kind: FeatureKind;
  props: PropsItem;
}

/** Item ainda não gravado. */
export type NovoItemBiblioteca = Omit<ItemBiblioteca, 'id'>;

/** Onde a biblioteca fica gravada. */
export interface ArmazenamentoBiblioteca {
  listar(): Promise<ItemBiblioteca[]>;
  adicionar(item: NovoItemBiblioteca): Promise<ItemBiblioteca>;
  excluir(id: string): Promise<void>;
  /** Acrescenta os itens novos e atualiza os que já existem com o mesmo nome. */
  incorporar(itens: NovoItemBiblioteca[]): Promise<{ novos: number; atualizados: number }>;
}

export const MAX_NOME_ITEM = 80;

const TIPOS = new Set<string>(Object.keys(KIND_LABELS));

/** Propriedades de estilo aceitas num item, com o tipo de cada uma. */
const CAMPOS: Record<keyof PropsItem, 'string' | 'number' | 'boolean'> = {
  color: 'string',
  width: 'number',
  dash: 'boolean',
  fillOpacity: 'number',
  text: 'string',
  fontSize: 'number',
  background: 'boolean',
  symbol: 'string',
  size: 'number',
  rotation: 'number',
  opacity: 'number',
  image: 'string',
  imageWidth: 'number',
  lockScale: 'boolean',
  refResolution: 'number',
};

/** Só imagens embutidas (data URL) entram na biblioteca. */
const IMAGEM = /^data:image\/(png|jpe?g|gif|webp|svg\+xml)[;,]/i;

/** Texto sem acentos, em minúsculas e com espaços simples (para comparar nomes). */
export function chaveNome(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Fica só com as propriedades de estilo conhecidas e do tipo certo. Os dados da biblioteca
 * vêm do Firebase e de arquivos KMZ: o que não for reconhecido fica de fora.
 */
export function limparProps(raw: unknown): PropsItem {
  const origem = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const props: Record<string, unknown> = {};
  for (const [campo, tipo] of Object.entries(CAMPOS)) {
    const valor = origem[campo];
    if (typeof valor !== tipo) continue;
    if (tipo === 'number' && !Number.isFinite(valor)) continue;
    if (campo === 'image' && !IMAGEM.test(valor as string)) continue;
    props[campo] = valor;
  }
  return props as PropsItem;
}

/** Item da biblioteca a partir das propriedades de um objeto do croqui (null se não servir). */
export function itemDeObjeto(raw: unknown): NovoItemBiblioteca | null {
  const origem = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const kind = origem['kind'];
  if (typeof kind !== 'string' || !TIPOS.has(kind)) return null;
  const props = limparProps(origem);
  if (kind === 'image' && !props.image) return null;
  const nome =
    String(origem['name'] ?? '')
      .trim()
      .slice(0, MAX_NOME_ITEM) || KIND_LABELS[kind as FeatureKind];
  return { nome, kind: kind as FeatureKind, props };
}

/** Item lido do armazenamento (null se os dados não formarem um item válido). */
export function itemGravado(id: string, dados: unknown): ItemBiblioteca | null {
  const origem = (dados && typeof dados === 'object' ? dados : {}) as Record<string, unknown>;
  const kind = origem['kind'];
  const nome = typeof origem['nome'] === 'string' ? origem['nome'].trim() : '';
  if (!id || !nome || typeof kind !== 'string' || !TIPOS.has(kind)) return null;
  const props = limparProps(origem['props']);
  if (kind === 'image' && !props.image) return null;
  return { id, nome: nome.slice(0, MAX_NOME_ITEM), kind: kind as FeatureKind, props };
}

/** Um item por nome (o primeiro de cada nome fica). */
export function itensUnicos(itens: NovoItemBiblioteca[]): NovoItemBiblioteca[] {
  const vistos = new Set<string>();
  return itens.filter((item) => {
    const chave = chaveNome(item.nome);
    if (vistos.has(chave)) return false;
    vistos.add(chave);
    return true;
  });
}

const ICONES = /^icones?$/;

/**
 * Camada com os ícones disponíveis (pasta "ICONES" do My Maps). Um KMZ exportado de uma
 * camada só não tem pasta: a camada se chama "Importado" e o nome fica no documento.
 */
export function ehCamadaDeIcones(nomeCamada: string, nomeCroqui = ''): boolean {
  const ultima = nomeCamada.split(' / ').pop() ?? '';
  if (ICONES.test(chaveNome(ultima))) return true;
  return nomeCamada === 'Importado' && ICONES.test(chaveNome(nomeCroqui));
}

/** Itens da biblioteca a partir dos objetos de uma camada gravada (GeoJSON). */
export function itensDeCamada(features: object): NovoItemBiblioteca[] {
  const lista = (features as { features?: { properties?: unknown }[] })?.features;
  if (!Array.isArray(lista)) return [];
  return itensUnicos(
    lista
      .map((f) => itemDeObjeto(f?.properties))
      .filter((item): item is NovoItemBiblioteca => !!item),
  );
}

/** Croqui lido de um KML/KMZ, sem as camadas de ícones, e os itens que elas tinham. */
export function separarIcones<T extends { name: string; layers: { name: string; features: object }[] }>(
  croqui: T,
): { croqui: T; icones: NovoItemBiblioteca[] } {
  const deIcones = croqui.layers.filter((l) => ehCamadaDeIcones(l.name, croqui.name));
  if (!deIcones.length) return { croqui, icones: [] };
  return {
    croqui: { ...croqui, layers: croqui.layers.filter((l) => !deIcones.includes(l)) },
    icones: itensUnicos(deIcones.flatMap((l) => itensDeCamada(l.features))),
  };
}

/** Ordem da biblioteca: alfabética, com números em ordem numérica ("Faixa 2" antes de "Faixa 10"). */
function ordenar(itens: ItemBiblioteca[]): ItemBiblioteca[] {
  return [...itens].sort((a, b) =>
    a.nome.localeCompare(b.nome, 'pt-BR', { sensitivity: 'base', numeric: true }),
  );
}

/** Janela que pede o nome de um item (duplicar ou acrescentar o objeto selecionado). */
export interface PedidoNome {
  titulo: string;
  texto: string;
  nome: string;
  confirmar: string;
  /** Grava com o nome escolhido. Se der erro, a janela continua aberta com o aviso. */
  acao: (nome: string) => Promise<void>;
}

/** Estado da biblioteca no editor aberto (uma instância por editor). */
@Injectable()
export class BibliotecaCroqui {
  readonly itens = signal<ItemBiblioteca[]>([]);
  readonly carregando = signal(false);
  readonly erro = signal(false);
  /** O editor recebeu onde gravar a biblioteca. */
  readonly ativa = signal(false);
  readonly pedidoNome = signal<PedidoNome | null>(null);

  private armazenamento: ArmazenamentoBiblioteca | null = null;

  configurar(armazenamento: ArmazenamentoBiblioteca | null): void {
    this.armazenamento = armazenamento;
    this.ativa.set(!!armazenamento);
    if (armazenamento) void this.recarregar();
  }

  async recarregar(): Promise<void> {
    if (!this.armazenamento) return;
    this.carregando.set(true);
    this.erro.set(false);
    try {
      this.itens.set(ordenar(await this.armazenamento.listar()));
    } catch (e) {
      console.error('Erro ao carregar a biblioteca de objetos:', e);
      this.erro.set(true);
    } finally {
      this.carregando.set(false);
    }
  }

  /** Já existe um item com esse nome (sem diferenciar maiúsculas e acentos)? */
  existe(nome: string): boolean {
    const chave = chaveNome(nome);
    return this.itens().some((i) => chaveNome(i.nome) === chave);
  }

  /** O nome, ou o nome com " (2)", " (3)"... se ele já estiver em uso. */
  nomeLivre(nome: string): string {
    const base = nome.trim().slice(0, MAX_NOME_ITEM - 5) || 'Item';
    if (!this.existe(base)) return base;
    for (let n = 2; ; n++) if (!this.existe(`${base} (${n})`)) return `${base} (${n})`;
  }

  async adicionar(item: NovoItemBiblioteca): Promise<ItemBiblioteca> {
    const novo = await this.exigir().adicionar(item);
    this.itens.update((lista) => ordenar([...lista, novo]));
    return novo;
  }

  duplicar(item: ItemBiblioteca, nome: string): Promise<ItemBiblioteca> {
    return this.adicionar({ nome, kind: item.kind, props: { ...item.props } });
  }

  async excluir(item: ItemBiblioteca): Promise<void> {
    await this.exigir().excluir(item.id);
    this.itens.update((lista) => lista.filter((i) => i.id !== item.id));
  }

  async incorporar(itens: NovoItemBiblioteca[]): Promise<{ novos: number; atualizados: number }> {
    const resultado = await this.exigir().incorporar(itens);
    await this.recarregar();
    return resultado;
  }

  pedirNome(pedido: PedidoNome): void {
    this.pedidoNome.set(pedido);
  }

  fecharPedido(): void {
    this.pedidoNome.set(null);
  }

  private exigir(): ArmazenamentoBiblioteca {
    if (!this.armazenamento) throw new Error('A biblioteca não está disponível.');
    return this.armazenamento;
  }
}
