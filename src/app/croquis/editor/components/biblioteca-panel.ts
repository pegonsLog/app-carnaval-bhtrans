import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { CroquiStore } from '../croqui.store';
import { BibliotecaCroqui, MAX_NOME_ITEM, chaveNome, type ItemBiblioteca, type PedidoNome } from '../biblioteca';
import { KIND_LABELS, DEFAULT_PROPS } from '../map/styles';
import { symbolDataUrl } from '../map/symbols';
import { IconComponent, Icons } from '../shared/icon';
import { AutoFocus } from '../shared/auto-focus';

/**
 * Biblioteca de objetos: clicar num item cria objetos iguais a ele no croqui (ícones e textos
 * com um clique no mapa; linhas e polígonos desenhando). Cada item pode ser duplicado ou
 * excluído da biblioteca.
 */
@Component({
  selector: 'app-biblioteca-panel',
  imports: [IconComponent, AutoFocus],
  template: `
    <div class="mb-1 flex items-center justify-between">
      <h2 class="section-title">
        <svg [appIcon]="icons.Library" class="size-3.5"></svg> Biblioteca
        <span
          class="rounded-full bg-slate-100 px-1.5 text-[10px] leading-4 font-semibold tracking-normal text-slate-500 tabular-nums"
          >{{ biblioteca.itens().length }}</span
        >
      </h2>
    </div>
    <p class="mb-3 text-[11px] text-slate-400">
      Clique num item e depois no mapa. Linhas e polígonos: desenhe com o estilo do item.
    </p>

    @if (biblioteca.carregando() && !biblioteca.itens().length) {
      <p class="flex items-center gap-2 py-2 text-xs text-slate-500">
        <svg [appIcon]="icons.LoaderCircle" class="size-4 animate-spin text-blue-600"></svg>
        Carregando a biblioteca...
      </p>
    } @else if (biblioteca.erro()) {
      <div class="callout bg-red-50 text-red-900/80">
        <svg [appIcon]="icons.TriangleAlert" class="mt-px size-3.5 shrink-0 text-red-500"></svg>
        <div>
          <p>Não foi possível carregar a biblioteca.</p>
          <button type="button" class="btn btn-sm mt-2" (click)="biblioteca.recarregar()">
            Tentar de novo
          </button>
        </div>
      </div>
    } @else if (!biblioteca.itens().length) {
      <div class="callout">
        <svg [appIcon]="icons.Info" class="mt-px size-3.5 shrink-0 text-slate-400"></svg>
        <p>
          A biblioteca está vazia. Leve a camada ICONES de um croqui para cá (botão em Camadas),
          importe um KMZ com a pasta ICONES ou acrescente um objeto selecionado.
        </p>
      </div>
    } @else {
      <div class="relative mb-2">
        <svg
          [appIcon]="icons.Search"
          class="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-slate-400"
        ></svg>
        <input
          class="input-soft h-8 pl-8 text-xs"
          placeholder="Procurar na biblioteca"
          aria-label="Procurar na biblioteca"
          [value]="busca()"
          (input)="busca.set($any($event.target).value)"
        />
      </div>
      <div class="scroll-thin -mx-1 max-h-80 overflow-y-auto px-1 py-1">
        <div class="grid grid-cols-3 gap-1.5">
          @for (item of filtrados(); track item.id) {
            @let ativo = store.modelo()?.id === item.id;
            <div class="group relative">
              <button
                type="button"
                class="flex h-[76px] w-full flex-col items-center justify-center gap-1 rounded-xl border px-1 pt-1.5 pb-1 text-slate-600 shadow-xs transition"
                [class]="
                  ativo
                    ? 'border-blue-500 bg-blue-50 text-blue-700 ring-2 ring-blue-500/15'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                "
                [attr.aria-pressed]="ativo"
                [title]="item.nome + ' (' + tipo(item) + ')'"
                (click)="usar(item)"
              >
                <span class="grid size-9 shrink-0 place-items-center">
                  @switch (item.kind) {
                    @case ('image') {
                      <img [src]="item.props.image" alt="" class="max-h-9 max-w-9 object-contain" />
                    }
                    @case ('symbol') {
                      <img [src]="simbolo(item)" alt="" class="size-8" />
                    }
                    @case ('text') {
                      <span class="text-sm font-semibold" [style.color]="cor(item)">Aa</span>
                    }
                    @case ('line') {
                      <svg viewBox="0 0 40 40" class="size-9" aria-hidden="true">
                        <path
                          d="M5 31 C 14 8, 24 34, 35 9"
                          fill="none"
                          stroke-linecap="round"
                          [attr.stroke]="cor(item)"
                          [attr.stroke-width]="espessura(item)"
                          [attr.stroke-dasharray]="item.props.dash ? '6 4' : null"
                        />
                      </svg>
                    }
                    @case ('arrow') {
                      <svg viewBox="0 0 40 40" class="size-9" aria-hidden="true">
                        <path
                          d="M7 33 L30 10"
                          fill="none"
                          stroke-linecap="round"
                          [attr.stroke]="cor(item)"
                          [attr.stroke-width]="espessura(item)"
                          [attr.stroke-dasharray]="item.props.dash ? '6 4' : null"
                        />
                        <path d="M35 5 L22 9 L31 18 Z" [attr.fill]="cor(item)" />
                      </svg>
                    }
                    @case ('circle') {
                      <svg viewBox="0 0 40 40" class="size-9" aria-hidden="true">
                        <circle cx="20" cy="20" r="14" [attr.fill]="cor(item)" [attr.fill-opacity]="preenchimento(item)" [attr.stroke]="cor(item)" [attr.stroke-width]="espessura(item)" [attr.stroke-dasharray]="item.props.dash ? '6 4' : null" />
                      </svg>
                    }
                    @case ('rectangle') {
                      <svg viewBox="0 0 40 40" class="size-9" aria-hidden="true">
                        <rect x="6" y="9" width="28" height="22" rx="1" [attr.fill]="cor(item)" [attr.fill-opacity]="preenchimento(item)" [attr.stroke]="cor(item)" [attr.stroke-width]="espessura(item)" [attr.stroke-dasharray]="item.props.dash ? '6 4' : null" />
                      </svg>
                    }
                    @default {
                      <svg viewBox="0 0 40 40" class="size-9" aria-hidden="true">
                        <path d="M8 30 L11 11 L28 6 L35 24 L22 34 Z" stroke-linejoin="round" [attr.fill]="cor(item)" [attr.fill-opacity]="preenchimento(item)" [attr.stroke]="cor(item)" [attr.stroke-width]="espessura(item)" [attr.stroke-dasharray]="item.props.dash ? '6 4' : null" />
                      </svg>
                    }
                  }
                </span>
                <span class="line-clamp-2 w-full text-center text-[10px] leading-tight font-medium">{{
                  item.nome
                }}</span>
              </button>
              <div
                class="absolute top-1 right-1 flex gap-0.5 opacity-0 transition group-focus-within:opacity-100 group-hover:opacity-100"
              >
                <button
                  type="button"
                  class="grid size-5 place-items-center rounded-md bg-white/95 text-slate-500 shadow-xs ring-1 ring-slate-200 transition hover:text-slate-900"
                  title="Duplicar na biblioteca"
                  [attr.aria-label]="'Duplicar ' + item.nome + ' na biblioteca'"
                  (click)="duplicar(item)"
                >
                  <svg [appIcon]="icons.Copy" class="size-3"></svg>
                </button>
                <button
                  type="button"
                  class="grid size-5 place-items-center rounded-md bg-white/95 text-slate-500 shadow-xs ring-1 ring-slate-200 transition hover:text-red-600"
                  title="Excluir da biblioteca"
                  [attr.aria-label]="'Excluir ' + item.nome + ' da biblioteca'"
                  (click)="excluir(item)"
                >
                  <svg [appIcon]="icons.Trash2" class="size-3"></svg>
                </button>
              </div>
            </div>
          } @empty {
            <p class="col-span-3 py-3 text-center text-xs text-slate-400">Nenhum item com esse nome.</p>
          }
        </div>
      </div>
    }

    @if (biblioteca.pedidoNome(); as pedido) {
      <div
        class="ui fixed inset-0 z-50 grid place-items-center bg-slate-900/40 p-4 backdrop-blur-[2px]"
        (click)="fecharPedido()"
      >
        <form
          role="dialog"
          aria-modal="true"
          aria-labelledby="biblioteca-nome-titulo"
          aria-describedby="biblioteca-nome-texto"
          class="menu-pop w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl shadow-slate-900/20"
          (click)="$event.stopPropagation()"
          (submit)="$event.preventDefault(); confirmarPedido(pedido, campoNome.value)"
        >
          <div class="flex items-start gap-4">
            <span
              class="grid size-11 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-600"
            >
              <svg [appIcon]="icons.Library" class="size-5"></svg>
            </span>
            <div class="min-w-0 flex-1">
              <h2 id="biblioteca-nome-titulo" class="panel-title">{{ pedido.titulo }}</h2>
              <p id="biblioteca-nome-texto" class="mt-1.5 text-sm leading-relaxed text-slate-500">
                {{ pedido.texto }}
              </p>
            </div>
          </div>
          <label class="field mt-5">
            <span class="field-label">Nome do item</span>
            <input
              #campoNome
              appAutoFocus
              class="input"
              [maxLength]="maxNome"
              [value]="pedido.nome"
              (input)="nomeDigitado.set(campoNome.value)"
              (keydown.escape)="fecharPedido()"
            />
          </label>
          @if (nomeRepetido()) {
            <p class="mt-2 text-xs text-red-600">Já existe um item com esse nome na biblioteca.</p>
          } @else if (erroPedido(); as erro) {
            <p class="mt-2 text-xs text-red-600">{{ erro }}</p>
          }
          <div class="mt-6 flex flex-wrap justify-end gap-2">
            <button type="button" class="btn" (click)="fecharPedido()">Cancelar</button>
            <button
              type="submit"
              class="btn btn-primary"
              [disabled]="!nomeDigitado().trim() || nomeRepetido() || gravando()"
            >
              @if (gravando()) {
                <svg [appIcon]="icons.LoaderCircle" class="size-4 animate-spin"></svg> Gravando...
              } @else {
                <svg [appIcon]="icons.Check" class="size-4"></svg> {{ pedido.confirmar }}
              }
            </button>
          </div>
        </form>
      </div>
    }
  `,
})
export class BibliotecaPanel {
  protected readonly store = inject(CroquiStore);
  protected readonly biblioteca = inject(BibliotecaCroqui);
  protected readonly icons = Icons;
  protected readonly maxNome = MAX_NOME_ITEM;

  protected readonly busca = signal('');
  protected readonly filtrados = computed(() => {
    const termo = chaveNome(this.busca());
    const itens = this.biblioteca.itens();
    return termo ? itens.filter((i) => chaveNome(i.nome).includes(termo)) : itens;
  });

  /** Janela de nome: texto digitado, gravação em andamento e erro da última tentativa. */
  protected readonly nomeDigitado = signal('');
  protected readonly gravando = signal(false);
  protected readonly erroPedido = signal('');
  protected readonly nomeRepetido = computed(() => {
    const nome = this.nomeDigitado().trim();
    return !!nome && this.biblioteca.existe(nome);
  });

  constructor() {
    // Cada janela aberta começa com o nome sugerido e sem erro
    effect(() => {
      const pedido = this.biblioteca.pedidoNome();
      untracked(() => {
        this.nomeDigitado.set(pedido?.nome ?? '');
        this.erroPedido.set('');
      });
    });
  }

  protected tipo(item: ItemBiblioteca): string {
    return KIND_LABELS[item.kind];
  }

  protected cor(item: ItemBiblioteca): string {
    return item.props.color ?? DEFAULT_PROPS.color;
  }

  /** Espessura da miniatura: a do item, dentro de um limite que caiba no desenho. */
  protected espessura(item: ItemBiblioteca): number {
    return Math.min(6, Math.max(1.5, item.props.width ?? DEFAULT_PROPS.width));
  }

  protected preenchimento(item: ItemBiblioteca): number {
    return Math.max(0.12, item.props.fillOpacity ?? DEFAULT_PROPS.fillOpacity);
  }

  protected simbolo(item: ItemBiblioteca): string {
    return symbolDataUrl(item.props.symbol ?? DEFAULT_PROPS.symbol, this.cor(item));
  }

  /** Começa a criar objetos com o item; clicar de novo no item em uso encerra. */
  protected usar(item: ItemBiblioteca): void {
    if (this.store.modelo()?.id === item.id) this.store.cancelDrawing();
    else this.store.usarModelo(item);
  }

  protected duplicar(item: ItemBiblioteca): void {
    this.biblioteca.pedirNome({
      titulo: 'Duplicar item da biblioteca',
      texto: `Cria outro item igual a "${item.nome}", com o nome que você escolher.`,
      nome: this.biblioteca.nomeLivre(`${item.nome} (cópia)`),
      confirmar: 'Duplicar',
      acao: async (nome) => {
        await this.biblioteca.duplicar(item, nome);
        this.store.flash(`"${nome}" foi criado na biblioteca.`);
      },
    });
  }

  protected async excluir(item: ItemBiblioteca): Promise<void> {
    const pergunta =
      `Excluir "${item.nome}" da biblioteca?\n\n` +
      'Ele some da biblioteca de todos os croquis. Os objetos já desenhados continuam onde estão.';
    if (!confirm(pergunta)) return;
    if (this.store.modelo()?.id === item.id) this.store.cancelDrawing();
    try {
      await this.biblioteca.excluir(item);
      this.store.flash(`"${item.nome}" foi excluído da biblioteca.`);
    } catch (e) {
      console.error('Erro ao excluir item da biblioteca:', e);
      this.store.flash('Não foi possível excluir o item da biblioteca.');
    }
  }

  protected fecharPedido(): void {
    if (!this.gravando()) this.biblioteca.fecharPedido();
  }

  protected async confirmarPedido(pedido: PedidoNome, valor: string): Promise<void> {
    const nome = valor.trim().slice(0, MAX_NOME_ITEM);
    if (!nome || this.biblioteca.existe(nome) || this.gravando()) return;
    this.gravando.set(true);
    this.erroPedido.set('');
    try {
      await pedido.acao(nome);
      this.biblioteca.fecharPedido();
    } catch (e) {
      console.error('Erro ao gravar na biblioteca:', e);
      this.erroPedido.set('Não foi possível gravar na biblioteca. Tente de novo.');
    } finally {
      this.gravando.set(false);
    }
  }
}
