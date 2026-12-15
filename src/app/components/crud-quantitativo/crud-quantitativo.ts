import { Directive, EventEmitter, Input, OnInit, Output } from '@angular/core';
import {
  Quantitativo,
  TipoQuantitativo,
  lerQuantitativos,
  totalQuantitativos,
} from '../../interfaces/quantitativos.interface';

/**
 * Base dos CRUDs de quantitativos (fechamentos, reservas de área, agentes e
 * faixas de pano). Todos têm local, quantidade e descrição; cada componente só
 * informa o tipo. O template e o estilo ficam em crud-quantitativo.html/.scss.
 *
 * A lista é editada em memória e só é gravada no bloco ao clicar em
 * "Salvar Alterações" (evento `salvar`).
 */
@Directive()
export abstract class CrudQuantitativoBase implements OnInit {
  @Input() bloco: any;
  /** Gravando no Firestore: desabilita os botões do modal. */
  @Input() salvando = false;
  @Output() fechar = new EventEmitter<void>();
  @Output() salvar = new EventEmitter<Quantitativo[]>();

  abstract readonly tipo: TipoQuantitativo;

  itens: Quantitativo[] = [];
  indiceEditando = -1;
  mostrarForm = false;
  formItem: Quantitativo = this.novoItem();
  /** Houve mudança na lista desde que o modal abriu. */
  alterado = false;

  ngOnInit(): void {
    this.itens = lerQuantitativos(this.bloco, this.tipo.campo);
  }

  get total(): number {
    return totalQuantitativos(this.itens);
  }

  get nenhum(): string {
    return this.tipo.genero === 'a' ? 'Nenhuma' : 'Nenhum';
  }

  get cadastrado(): string {
    return this.tipo.genero === 'a' ? 'cadastrada' : 'cadastrado';
  }

  /** Local preenchido e quantidade inteira a partir de 1. */
  get formValido(): boolean {
    const qtd = Number(this.formItem.quantidade);
    return !!this.formItem.local.trim() && Number.isInteger(qtd) && qtd >= 1;
  }

  novoItem(): Quantitativo {
    return { local: '', quantidade: 1, descricao: '' };
  }

  abrirFormNovo(): void {
    this.formItem = this.novoItem();
    this.indiceEditando = -1;
    this.mostrarForm = true;
  }

  editarItem(item: Quantitativo, index: number): void {
    this.formItem = { ...item };
    this.indiceEditando = index;
    this.mostrarForm = true;
  }

  excluirItem(index: number): void {
    this.itens.splice(index, 1);
    this.alterado = true;
  }

  salvarItem(): void {
    if (!this.formValido) return;
    const item: Quantitativo = {
      local: this.formItem.local.trim(),
      quantidade: Number(this.formItem.quantidade),
      descricao: this.formItem.descricao.trim(),
    };
    if (this.indiceEditando >= 0) this.itens[this.indiceEditando] = item;
    else this.itens.push(item);
    this.alterado = true;
    this.cancelarForm();
  }

  cancelarForm(): void {
    this.mostrarForm = false;
    this.formItem = this.novoItem();
    this.indiceEditando = -1;
  }

  onSalvar(): void {
    if (this.salvando) return;
    this.salvar.emit(this.itens.map((item) => ({ ...item })));
  }

  onFechar(): void {
    if (this.salvando) return;
    if (this.alterado && !confirm('As alterações ainda não foram salvas. Fechar mesmo assim?')) return;
    this.fechar.emit();
  }
}
