import { Directive, EventEmitter, Input, OnInit, Output } from '@angular/core';
import {
  Agente,
  ReservaArea,
  ItemReserva,
  TipoQuantitativo,
  formatarItemReserva,
} from '../../interfaces/quantitativos.interface';

/**
 * Base dos CRUDs em que cada local tem uma lista de itens com quantidade:
 * reservas de área ("01 Cavalete", "01 Trânsito Local") e agentes
 * ("01 BHTRANS", "01 Guarda Municipal", com a atividade).
 *
 * O template fica em crud-local-itens.html e o estilo em
 * crud-quantitativo.scss. A lista é editada em memória e só é gravada no bloco
 * ao clicar em "Salvar Alterações" (evento `salvar`).
 */
@Directive()
export abstract class CrudLocalItensBase implements OnInit {
  @Input() bloco: any;
  /** Gravando no Firestore: desabilita os botões do modal. */
  @Input() salvando = false;
  @Output() fechar = new EventEmitter<void>();
  @Output() salvar = new EventEmitter<Agente[]>();

  abstract readonly tipo: TipoQuantitativo;
  /** Rótulo da lista de itens no formulário ("Quantidade" ou "Agente"). */
  abstract readonly rotuloItens: string;
  /** Exemplos para a primeira e as demais linhas de item. */
  abstract readonly exemplosItem: [string, string];
  /** Texto do botão que acrescenta uma linha de item. */
  abstract readonly textoMaisItem: string;
  /** Texto da lista vazia. */
  abstract readonly vazio: string;
  /** Tem o campo de texto extra (atividade dos agentes)? */
  abstract readonly comAtividade: boolean;
  /** Lê os registros gravados no bloco. */
  protected abstract ler(bloco: any): ReservaArea[];

  readonly formatar = formatarItemReserva;

  registros: (ReservaArea & { atividade?: string })[] = [];
  indiceEditando = -1;
  mostrarForm = false;
  formLocal = '';
  formAtividade = '';
  formItens: ItemReserva[] = [this.novoItem()];
  /** Houve mudança na lista desde que o modal abriu. */
  alterado = false;

  ngOnInit(): void {
    this.registros = this.ler(this.bloco);
  }

  /** Local preenchido e todos os itens com quantidade inteira a partir de 1 e nome. */
  get formValido(): boolean {
    return (
      !!this.formLocal.trim() &&
      this.formItens.length > 0 &&
      this.formItens.every((i) => {
        const qtd = Number(i.quantidade);
        return Number.isInteger(qtd) && qtd >= 1 && !!String(i.item ?? '').trim();
      })
    );
  }

  novoItem(): ItemReserva {
    return { quantidade: 1, item: '' };
  }

  abrirFormNovo(): void {
    this.formLocal = '';
    this.formAtividade = '';
    this.formItens = [this.novoItem()];
    this.indiceEditando = -1;
    this.mostrarForm = true;
  }

  editarRegistro(registro: ReservaArea & { atividade?: string }, index: number): void {
    this.formLocal = registro.local;
    this.formAtividade = registro.atividade || '';
    this.formItens = registro.itens.length ? registro.itens.map((i) => ({ ...i })) : [this.novoItem()];
    this.indiceEditando = index;
    this.mostrarForm = true;
  }

  excluirRegistro(index: number): void {
    this.registros.splice(index, 1);
    this.alterado = true;
  }

  adicionarItem(): void {
    this.formItens.push(this.novoItem());
  }

  removerItem(index: number): void {
    if (this.formItens.length > 1) this.formItens.splice(index, 1);
  }

  salvarRegistro(): void {
    if (!this.formValido) return;
    const registro: Agente = {
      local: this.formLocal.trim(),
      itens: this.formItens.map((i) => ({ quantidade: Number(i.quantidade), item: String(i.item).trim() })),
      atividade: this.comAtividade ? this.formAtividade.trim() : '',
    };
    if (this.indiceEditando >= 0) this.registros[this.indiceEditando] = registro;
    else this.registros.push(registro);
    this.alterado = true;
    this.cancelarForm();
  }

  cancelarForm(): void {
    this.mostrarForm = false;
    this.formLocal = '';
    this.formAtividade = '';
    this.formItens = [this.novoItem()];
    this.indiceEditando = -1;
  }

  onSalvar(): void {
    if (this.salvando) return;
    // Reservas de área não gravam o campo atividade
    this.salvar.emit(
      this.registros.map((r) => ({
        local: r.local,
        itens: r.itens.map((i) => ({ ...i })),
        ...(this.comAtividade ? { atividade: r.atividade || '' } : {}),
      })) as Agente[],
    );
  }

  onFechar(): void {
    if (this.salvando) return;
    if (this.alterado && !confirm('As alterações ainda não foram salvas. Fechar mesmo assim?')) return;
    this.fechar.emit();
  }
}
