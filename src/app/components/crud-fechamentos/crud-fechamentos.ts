import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { heroXMark, heroPlus, heroPencil, heroTrash } from '@ng-icons/heroicons/outline';
import { TIPOS_QUANTITATIVO, lerFechamentos } from '../../interfaces/quantitativos.interface';
import { CrudLocalItensBase } from '../crud-local-itens/crud-local-itens';

/** CRUD de fechamentos: local e itens com quantidade ("01 Cavalete", "08 Balizadores"), sem descrição. */
@Component({
  selector: 'app-crud-fechamentos',
  imports: [CommonModule, FormsModule, NgIcon],
  viewProviders: [provideIcons({ heroXMark, heroPlus, heroPencil, heroTrash })],
  templateUrl: '../crud-local-itens/crud-local-itens.html',
  styleUrl: '../crud-quantitativo/crud-quantitativo.scss',
})
export class CrudFechamentosComponent extends CrudLocalItensBase {
  readonly tipo = TIPOS_QUANTITATIVO.fechamentos;
  readonly rotuloItens = 'Quantidade';
  readonly exemplosItem: [string, string] = ['Ex.: Cavalete', 'Ex.: Trânsito Local'];
  readonly textoMaisItem = 'Adicionar item';
  readonly vazio = 'Nenhum fechamento cadastrado';
  readonly comAtividade = false;

  protected ler(bloco: any) {
    return lerFechamentos(bloco);
  }
}
