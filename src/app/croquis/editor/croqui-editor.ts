import {
  Component,
  ElementRef,
  NgZone,
  OnDestroy,
  ViewEncapsulation,
  afterNextRender,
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
import { AutoFocus } from './shared/auto-focus';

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
  imports: [IconComponent, Toolbar, LayersPanel, BasePanel, PropertiesPanel, SearchBox, AutoFocus],
  templateUrl: './croqui-editor.html',
  styleUrl: './croqui-editor.css',
  encapsulation: ViewEncapsulation.None,
  providers: [CroquiStore],
  host: { '(document:keydown)': 'onKey($event)', class: 'croqui-root' },
})
export class CroquiEditorComponent implements OnDestroy {
  protected readonly store = inject(CroquiStore);
  private readonly zone = inject(NgZone);
  protected readonly icons = Icons;

  /** Croqui salvo a abrir; sem ele o editor começa um croqui vazio. */
  readonly initial = input<SavedCroqui | null>(null);
  readonly nomeInicial = input('Novo croqui');
  /** Grava o croqui no Firebase. Rejeita a promessa em caso de erro. */
  readonly save = input.required<(croqui: CroquiSalvo) => Promise<void>>();
  readonly voltar = output<void>();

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
    if (file) await this.store.openFile(file);
  }

  protected onKey(event: KeyboardEvent): void {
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
      else if (SHORTCUTS[key]) this.store.setTool(SHORTCUTS[key]);
    }
  }
}
