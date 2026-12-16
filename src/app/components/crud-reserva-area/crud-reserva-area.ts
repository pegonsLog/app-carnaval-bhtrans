import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { heroXMark, heroPlus, heroPencil, heroTrash } from '@ng-icons/heroicons/outline';
import { TIPOS_QUANTITATIVO, lerReservasArea } from '../../interfaces/quantitativos.interface';
import { CrudLocalItensBase } from '../crud-local-itens/crud-local-itens';

/** CRUD de reservas de área: local e itens com quantidade ("01 Cavalete"), sem descrição. */
@Component({
  selector: 'app-crud-reserva-area',
  imports: [CommonModule, FormsModule, NgIcon],
  viewProviders: [provideIcons({ heroXMark, heroPlus, heroPencil, heroTrash })],
  templateUrl: '../crud-local-itens/crud-local-itens.html',
  styleUrl: '../crud-quantitativo/crud-quantitativo.scss',
})
export class CrudReservaAreaComponent extends CrudLocalItensBase {
  readonly tipo = TIPOS_QUANTITATIVO.reservasArea;
  readonly rotuloItens = 'Quantidade';
  readonly exemplosItem: [string, string] = ['Ex.: Cavalete', 'Ex.: Trânsito Local'];
  readonly textoMaisItem = 'Adicionar item';
  readonly vazio = 'Nenhuma reserva de área cadastrada';
  readonly comAtividade = false;

  protected ler(bloco: any) {
    return lerReservasArea(bloco);
  }
}
