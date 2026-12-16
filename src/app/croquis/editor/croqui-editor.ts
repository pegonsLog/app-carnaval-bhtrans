import {
  Component,
  ElementRef,
  NgZone,
  OnDestroy,
  ViewEncapsulation,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { CroquiStore, type CroquiImage, type SavedCroqui, type Tool } from './croqui.store';
import { IconComponent, Icons } from './shared/icon';
import { Toolbar } from './components/toolbar';
import { LayersPanel } from './components/layers-panel';
import { BasePanel } from './components/base-panel';
import { PropertiesPanel } from './components/properties-panel';
import { SearchBox } from './components/search-box';
import { BibliotecaPanel } from './components/biblioteca-panel';
import { AutoFocus } from './shared/auto-focus';
import {
  BibliotecaCroqui,
  separarIcones,
  type ArmazenamentoBiblioteca,
  type NovoItemBiblioteca,
} from './biblioteca';
import type { KmlImportResult } from './export/kml-import';

const SHORTCUTS: Record<string, Tool> = {
  v: 'select',
  s: 'symbol',
  t: 'text',
  l: 'line',
  a: 'arrow',
  p: 'polygon',
  r: 'rectangle',
  c: 'circle',
};

/** Um croqui que a importação do KMZ pode criar. */
interface ItemImportacao {
  nome: string;
  detalhe: string;
  marcado: boolean;
  dados: SavedCroqui;
}

/** Número de objetos numa coleção GeoJSON gravada pelo editor. */
function contarObjetos(features: object): number {
  const lista = (features as { features?: unknown[] })?.features;
  return Array.isArray(lista) ? lista.length : 0;
}

/** O que o editor entrega para ser gravado no Firebase. */
export interface CroquiSalvo {
  nome: string;
  dados: SavedCroqui;
  imagem: CroquiImage;
}

/**
 * Editor de croquis (cópia do app croquis-bh) dentro do app do carnaval.
 * Os estilos (Tailwind) só existem na página enquanto o editor está aberto.
 */
@Component({
  selector: 'app-croqui-editor',
  imports: [
    IconComponent,
    Toolbar,
    LayersPanel,
    BasePanel,
    PropertiesPanel,
    SearchBox,
    BibliotecaPanel,
    AutoFocus,
  ],
  templateUrl: './croqui-editor.html',
  styleUrl: './croqui-editor.css',
  encapsulation: ViewEncapsulation.None,
  providers: [CroquiStore, BibliotecaCroqui],
  host: { '(document:keydown)': 'onKey($event)', class: 'croqui-root' },
})
export class CroquiEditorComponent implements OnDestroy {
  protected readonly store = inject(CroquiStore);
  protected readonly biblioteca = inject(BibliotecaCroqui);
  private readonly zone = inject(NgZone);
  protected readonly icons = Icons;

  /** Croqui salvo a abrir; sem ele o editor começa um croqui vazio. */
  readonly initial = input<SavedCroqui | null>(null);
  readonly nomeInicial = input('Novo croqui');
  /** Grava o croqui no Firebase. Rejeita a promessa em caso de erro. */
  readonly save = input.required<(croqui: CroquiSalvo) => Promise<void>>();
  /**
   * Cria um croqui novo no bloco (sem mexer no croqui aberto). Com ela, importar
   * um KML/KMZ oferece criar um croqui por camada e um completo.
   */
  readonly saveNovo = input<((croqui: CroquiSalvo) => Promise<void>) | null>(null);
  /** Quantos croquis o bloco ainda pode receber (limite por bloco). */
  readonly vagas = input(0);
  /**
   * Onde fica a biblioteca de objetos (a mesma para todos os croquis). Sem ela, a biblioteca
   * não aparece e a pasta ICONES de um KMZ vira uma camada comum.
   */
  readonly armazenamentoBiblioteca = input<ArmazenamentoBiblioteca | null>(null);
  readonly voltar = output<void>();
  /** Croquis criados a partir de um KMZ (o editor pode voltar para a lista). */
  readonly importados = output<number>();

  protected readonly link = signal('');
  protected readonly exportOpen = signal(false);
  protected readonly saving = signal(false);
  protected readonly exportItems = [
    {
      id: 'pdf-paisagem',
      label: 'PDF A4 paisagem',
      hint: 'Título, mapa, escala e créditos',
      icon: Icons.RectangleHorizontal,
      tone: 'bg-rose-50 text-rose-600',
    },
    {
      id: 'pdf-retrato',
      label: 'PDF A4 retrato',
      hint: 'Mesmo conteúdo, folha em pé',
      icon: Icons.RectangleVertical,
      tone: 'bg-rose-50 text-rose-600',
    },
    {
      id: 'kmz',
      label: 'KMZ (Google Earth / My Maps)',
      hint: 'Com símbolos e imagens, uma pasta por camada',
      icon: Icons.Globe,
      tone: 'bg-emerald-50 text-emerald-600',
    },
    {
      id: 'kml',
      label: 'KML simples',
      hint: 'Só texto; símbolos viram alfinetes coloridos',
      icon: Icons.FileCode,
      tone: 'bg-teal-50 text-teal-600',
    },
    {
      id: 'png',
      label: 'Imagem PNG',
      hint: 'O que está na tela, com escala',
      icon: Icons.ImageDown,
      tone: 'bg-violet-50 text-violet-600',
    },
    {
      id: 'json',
      label: 'Arquivo do croqui (.croqui.json)',
      hint: 'Abre de volta aqui ou no app Croquis BH',
      icon: Icons.Save,
      tone: 'bg-sky-50 text-sky-600',
    },
  ] as const;

  private readonly mapEl = viewChild.required<ElementRef<HTMLElement>>('map');
  private readonly toolbar = viewChild.required(Toolbar);

  constructor() {
    // O mapa roda fora da zona do Angular: os sinais atualizam a tela sem
    // disparar a detecção de mudanças a cada movimento do mouse.
    afterNextRender(() => {
      this.biblioteca.configurar(this.armazenamentoBiblioteca());
      // Croqui aberto do Firebase já tem nome; um croqui novo pede o nome ao salvar
      if (this.initial()) this.nomeDefinido.set(true);
      this.zone.runOutsideAngular(() =>
        this.store.init(this.mapEl().nativeElement, this.initial(), this.nomeInicial()),
      );
    });
  }

  // ---------- nome do croqui ----------

  /** Janela de nome: ao salvar um croqui novo ou ao clicar no nome, no cabeçalho. */
  protected readonly nomeModal = signal<{ modo: 'salvar' | 'renomear'; valor: string } | null>(
    null,
  );
  protected readonly nomeDigitado = signal('');
  /** O usuário já deu nome ao croqui (croqui salvo antes ou nome confirmado na janela). */
  private readonly nomeDefinido = signal(false);
  private resolverNome?: (nome: string | null) => void;

  /** Abre a janela de nome e devolve o nome confirmado (null = cancelou). */
  private pedirNome(modo: 'salvar' | 'renomear'): Promise<string | null> {
    const atual = this.store.name().trim();
    // O nome automático ("Croqui 2") não é sugerido: o usuário escolhe o nome
    const valor = modo === 'renomear' || atual !== this.nomeInicial() ? atual : '';
    this.nomeDigitado.set(valor);
    this.nomeModal.set({ modo, valor });
    return new Promise((resolve) => (this.resolverNome = resolve));
  }

  protected confirmarNome(valor: string): void {
    const nome = valor.trim().slice(0, 80);
    if (nome) this.fecharNome(nome);
  }

  protected fecharNome(nome: string | null): void {
    this.nomeModal.set(null);
    const resolver = this.resolverNome;
    this.resolverNome = undefined;
    resolver?.(nome);
  }

  protected async renomear(): Promise<void> {
    if (this.nomeModal()) return;
    const nome = await this.pedirNome('renomear');
    if (nome === null) return;
    if (nome !== this.store.name()) this.store.setName(nome);
    this.nomeDefinido.set(true);
  }

  ngOnDestroy(): void {
    this.store.destroy();
  }

  /** Usado pelo guarda de rota: está criando croquis a partir de um KMZ? */
  criandoCroquis(): boolean {
    return this.criando() !== null;
  }

  /** Usado pelo guarda de rota: há alterações não salvas? */
  hasUnsavedChanges(): boolean {
    return this.store.hasUnsavedChanges();
  }

  protected goToLink(): void {
    if (!this.link().trim()) return;
    if (this.store.goToLink(this.link())) this.link.set('');
  }

  protected runExport(id: (typeof this.exportItems)[number]['id']): void {
    this.exportOpen.set(false);
    if (id === 'pdf-paisagem') this.store.exportPdf('landscape');
    else if (id === 'pdf-retrato') this.store.exportPdf('portrait');
    else if (id === 'kmz') this.store.exportKml(true);
    else if (id === 'kml') this.store.exportKml(false);
    else if (id === 'json') this.store.downloadFile();
    else this.store.exportPng();
  }

  protected openBhmap(): void {
    window.open(this.store.currentBhmapLink(), '_blank', 'noopener');
  }

  /** Salva no Firebase: dados do croqui e a imagem que vai para o documento do bloco. */
  protected async salvar(): Promise<boolean> {
    if (this.saving() || this.store.exporting() || this.nomeModal()) return false;
    if (!this.nomeDefinido()) {
      const nome = await this.pedirNome('salvar');
      if (nome === null) return false;
      this.store.setName(nome);
      this.nomeDefinido.set(true);
    }
    this.saving.set(true);
    this.store.message.set('Salvando o croqui...');
    try {
      const imagem = await this.store.captureImage();
      await this.save()({
        nome: this.store.name().trim() || 'Croqui',
        dados: this.store.serialize(),
        imagem,
      });
      this.store.markSaved();
      this.store.flash('Croqui salvo.');
      return true;
    } catch (e) {
      console.error('Erro ao salvar croqui:', e);
      this.store.flash(
        e instanceof Error && e.message
          ? `Não foi possível salvar: ${e.message}`
          : 'Não foi possível salvar o croqui.',
      );
      return false;
    } finally {
      this.saving.set(false);
    }
  }

  /** Janela "sair sem salvar?", aberta só quando há alterações não salvas. */
  protected readonly confirmClose = signal(false);

  protected sair(): void {
    if (this.store.hasUnsavedChanges()) this.confirmClose.set(true);
    else this.voltar.emit();
  }

  protected async closeChoice(choice: 'salvar' | 'descartar' | 'cancelar'): Promise<void> {
    this.confirmClose.set(false);
    if (choice === 'cancelar') return;
    if (choice === 'salvar' && !(await this.salvar())) return;
    this.store.markSaved();
    this.voltar.emit();
  }

  protected async open(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    // KML/KMZ com o editor ligado a um bloco: oferece criar um croqui por camada
    if (this.saveNovo() && (await this.store.isKml(file))) {
      await this.prepararImportacao(file);
      return;
    }
    await this.store.openFile(file);
  }

  // ---------- importar KMZ como vários croquis ----------

  /**
   * Janela de importação: arquivo lido (sem a pasta ICONES), lista de croquis que podem ser
   * criados e os objetos da pasta ICONES, que vão para a biblioteca.
   */
  protected readonly importacao = signal<{
    arquivo: File;
    itens: ItemImportacao[];
    resultado: KmlImportResult;
    icones: NovoItemBiblioteca[];
  } | null>(null);
  /** Progresso da criação dos croquis (null = parado). */
  protected readonly criando = signal<{ atual: number; total: number; nome: string } | null>(null);

  protected readonly selecionados = computed(
    () => this.importacao()?.itens.filter((i) => i.marcado).length ?? 0,
  );

  private async prepararImportacao(arquivo: File): Promise<void> {
    let lido: KmlImportResult;
    try {
      lido = await this.store.readKml(arquivo);
    } catch (e) {
      this.store.flash(e instanceof Error ? e.message : 'Não foi possível abrir o arquivo.');
      return;
    }
    // A pasta ICONES do My Maps vai para a biblioteca de objetos: não vira camada nem croqui
    const { croqui: semIcones, icones } = this.biblioteca.ativa()
      ? separarIcones(lido.croqui)
      : { croqui: lido.croqui, icones: [] as NovoItemBiblioteca[] };
    const resultado: KmlImportResult = { ...lido, croqui: semIcones };
    const base = resultado.croqui;
    // Camadas com objetos, na ordem do arquivo (no croqui a de cima é a última)
    const camadas = [...base.layers].reverse().filter((l) => contarObjetos(l.features) > 0);
    if (camadas.length === 0) {
      if (icones.length) await this.soIcones(icones);
      else this.store.flash('Nenhum ponto, linha ou polígono encontrado no arquivo.');
      return;
    }
    const total = camadas.reduce((n, l) => n + contarObjetos(l.features), 0);
    const itens: ItemImportacao[] = [
      {
        nome: 'Completo',
        detalhe: `Todas as ${camadas.length} camadas · ${total} objeto(s)`,
        marcado: true,
        // Completo = todas as camadas visíveis, mesmo as que estavam ocultas no arquivo
        dados: {
          ...base,
          name: 'Completo',
          view: undefined,
          layers: base.layers.map((l) => ({ ...l, visible: true })),
        } as SavedCroqui,
      },
    ];
    // Com uma camada só, o croqui da camada seria igual ao completo
    if (camadas.length > 1) {
      for (const camada of camadas) {
        const nome = camada.name.trim().slice(0, 80) || 'Camada';
        itens.push({
          nome,
          detalhe: `${contarObjetos(camada.features)} objeto(s)`,
          marcado: true,
          dados: {
            app: 'croquis-bh',
            version: 1,
            name: nome,
            activeLayerId: camada.id,
            layers: [{ ...camada, visible: true }],
          } as SavedCroqui,
        });
      }
    }
    // Marca só o que cabe no limite de croquis do bloco
    let vagas = this.vagas();
    for (const item of itens) {
      item.marcado = vagas > 0;
      if (item.marcado) vagas--;
    }
    this.importacao.set({ arquivo, itens, resultado, icones });
  }

  /** Arquivo só com a pasta ICONES (ex.: a camada exportada do My Maps): atualiza a biblioteca. */
  private async soIcones(icones: NovoItemBiblioteca[]): Promise<void> {
    const pergunta =
      `O arquivo só tem a pasta ICONES, com ${icones.length} objeto(s). ` +
      'Atualizar a biblioteca de objetos com eles?\n\n' +
      'Os itens com o mesmo nome de um item da biblioteca são atualizados.';
    if (!confirm(pergunta)) return;
    const resumo = await this.levarParaBiblioteca(icones);
    this.store.flash(resumo ? `Biblioteca atualizada: ${resumo}.` : this.textoBiblioteca(null));
  }

  /** Grava os itens na biblioteca. Devolve o resumo ("2 novo(s) e 67 atualizado(s)") ou null. */
  private async levarParaBiblioteca(icones: NovoItemBiblioteca[]): Promise<string | null> {
    try {
      const { novos, atualizados } = await this.biblioteca.incorporar(icones);
      return `${novos} item(ns) novo(s) e ${atualizados} atualizado(s)`;
    } catch (e) {
      console.error('Erro ao gravar a pasta ICONES na biblioteca:', e);
      return null;
    }
  }

  protected alternarItem(indice: number): void {
    this.importacao.update((imp) =>
      imp && {
        ...imp,
        itens: imp.itens.map((item, i) => (i === indice ? { ...item, marcado: !item.marcado } : item)),
      },
    );
  }

  protected fecharImportacao(): void {
    this.importacao.set(null);
  }

  /** Comportamento antigo: abre o arquivo neste croqui, substituindo o conteúdo. */
  protected async abrirNesteCroqui(): Promise<void> {
    const imp = this.importacao();
    this.importacao.set(null);
    if (!imp) return;
    const resumo = imp.icones.length ? await this.levarParaBiblioteca(imp.icones) : null;
    try {
      this.store.openKmlResult(imp.resultado);
    } catch (e) {
      this.store.flash(e instanceof Error ? e.message : 'Não foi possível abrir o arquivo.');
      return;
    }
    if (imp.icones.length) this.store.flash(`${this.store.message() ?? ''} ${this.textoBiblioteca(resumo)}`.trim());
  }

  /** Aviso sobre a pasta ICONES depois da importação. */
  private textoBiblioteca(resumo: string | null): string {
    return resumo
      ? `Pasta ICONES na biblioteca: ${resumo}.`
      : 'Não foi possível gravar a pasta ICONES na biblioteca de objetos.';
  }

  /**
   * Cria os croquis marcados: carrega cada um no mapa, enquadra os objetos,
   * gera a imagem e salva. No fim volta ao croqui que estava aberto.
   */
  protected async criarCroquis(): Promise<void> {
    const imp = this.importacao();
    const salvarNovo = this.saveNovo();
    if (!imp || !salvarNovo || this.criando()) return;
    const itens = imp.itens.filter((i) => i.marcado);
    if (!itens.length || itens.length > this.vagas()) return;
    this.importacao.set(null);
    // A pasta ICONES vai para a biblioteca enquanto os croquis são criados
    // (undefined = o arquivo não tinha a pasta; null = não conseguiu gravar)
    const biblioteca: Promise<string | null | undefined> = imp.icones.length
      ? this.levarParaBiblioteca(imp.icones)
      : Promise.resolve(undefined);

    const atual = this.store.serialize();
    const alterado = this.store.hasUnsavedChanges();
    let criados = 0;
    let erro = '';
    try {
      for (const item of itens) {
        this.criando.set({ atual: criados + 1, total: itens.length, nome: item.nome });
        let imagem = await this.store.renderImage(item.dados);
        // Sem o fundo do BHMap a imagem sairia só com os desenhos: tenta mais uma
        // vez (pode ter sido uma falha passageira) e, se continuar, para e avisa
        if (this.store.baseFalhou()) {
          await new Promise((r) => setTimeout(r, 3000));
          imagem = await this.store.renderImage(item.dados);
          if (this.store.baseFalhou()) {
            throw new Error(
              'o BHMap não respondeu e o fundo do mapa não carregou. Tente de novo mais tarde.',
            );
          }
        }
        // Guarda o enquadramento usado na imagem: o croqui abre do mesmo jeito
        await salvarNovo({ nome: item.nome, dados: this.store.serialize(), imagem });
        criados++;
      }
    } catch (e) {
      console.error('Erro ao criar croquis do KMZ:', e);
      erro = e instanceof Error && e.message ? e.message : 'erro desconhecido';
    } finally {
      this.store.restore(atual, alterado);
      this.criando.set(null);
    }

    const resumo = await biblioteca;
    const avisoBiblioteca = resumo === undefined ? '' : this.textoBiblioteca(resumo);
    if (erro) {
      this.store.flash(
        `${criados} de ${itens.length} croqui(s) criado(s). Parou por um erro: ${erro} ${avisoBiblioteca}`.trim(),
      );
    } else if (!this.store.hasUnsavedChanges() && resumo !== null) {
      this.importados.emit(criados);
    } else {
      this.store.flash(
        `${criados} croqui(s) criado(s). Eles estão na lista de croquis do bloco. ${avisoBiblioteca}`.trim(),
      );
    }
  }

  protected onKey(event: KeyboardEvent): void {
    // Criando croquis do KMZ: nada de atalhos até terminar
    if (this.criando()) {
      event.preventDefault();
      return;
    }
    if (this.importacao()) {
      if (event.key === 'Escape') this.fecharImportacao();
      return;
    }
    // Janela de nome da biblioteca aberta: os atalhos do editor ficam desligados
    if (this.biblioteca.pedidoNome()) {
      if (event.key === 'Escape') this.biblioteca.fecharPedido();
      return;
    }
    // Com a janela de nome aberta, os atalhos do editor ficam desligados
    if (this.nomeModal()) {
      if (event.key === 'Escape') this.fecharNome(null);
      return;
    }
    const target = event.target as HTMLElement;
    if (target.closest('input, textarea, select, [contenteditable]')) {
      if (event.key === 'Escape') target.blur();
      return;
    }
    const key = event.key.toLowerCase();
    if (this.confirmClose()) {
      if (key === 'escape') this.closeChoice('cancelar');
      return;
    }

    if (key === 'escape') {
      if (this.store.tool() !== 'select' || this.store.extending()) this.store.cancelDrawing();
      else this.store.clearSelection();
    } else if ((key === 'delete' || key === 'backspace') && this.store.selected()) {
      event.preventDefault();
      this.store.deleteSelected();
    } else if ((event.ctrlKey || event.metaKey) && key === 'd') {
      event.preventDefault();
      this.store.duplicateSelected();
    } else if ((event.ctrlKey || event.metaKey) && key === 's') {
      event.preventDefault();
      this.salvar();
    } else if (key === 'enter' && (this.store.tool() !== 'select' || this.store.extending())) {
      this.store.finishDrawing();
    } else if (!event.ctrlKey && !event.metaKey && !event.altKey) {
      if (key === 'i') this.toolbar().pick('image');
      else if (SHORTCUTS[key]) this.toolbar().pick(SHORTCUTS[key]);
    }
  }
}
