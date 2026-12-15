import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { heroXMark, heroPlus, heroPencil, heroTrash } from '@ng-icons/heroicons/outline';
import { TIPOS_QUANTITATIVO } from '../../interfaces/quantitativos.interface';
import { CrudQuantitativoBase } from '../crud-quantitativo/crud-quantitativo';

/** CRUD de reservas de área do bloco: local, quantidade e descrição. */
@Component({
  selector: 'app-crud-reserva-area',
  imports: [CommonModule, FormsModule, NgIcon],
  viewProviders: [provideIcons({ heroXMark, heroPlus, heroPencil, heroTrash })],
  templateUrl: '../crud-quantitativo/crud-quantitativo.html',
  styleUrl: '../crud-quantitativo/crud-quantitativo.scss',
})
export class CrudReservaAreaComponent extends CrudQuantitativoBase {
  readonly tipo = TIPOS_QUANTITATIVO.reservasArea;
}
