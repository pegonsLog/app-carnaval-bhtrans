import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { heroXMark, heroPlus, heroPencil, heroTrash } from '@ng-icons/heroicons/outline';
import { TIPOS_QUANTITATIVO, lerAgentes } from '../../interfaces/quantitativos.interface';
import { CrudLocalItensBase } from '../crud-local-itens/crud-local-itens';

/** CRUD de agentes: local, agentes com quantidade ("01 BHTRANS", "01 Guarda Municipal") e atividade. */
@Component({
  selector: 'app-crud-agentes',
  imports: [CommonModule, FormsModule, NgIcon],
  viewProviders: [provideIcons({ heroXMark, heroPlus, heroPencil, heroTrash })],
  templateUrl: '../crud-local-itens/crud-local-itens.html',
  styleUrl: '../crud-quantitativo/crud-quantitativo.scss',
})
export class CrudAgentesComponent extends CrudLocalItensBase {
  readonly tipo = TIPOS_QUANTITATIVO.agentes;
  readonly rotuloItens = 'Agente';
  readonly exemplosItem: [string, string] = ['Ex.: BHTRANS', 'Ex.: Guarda Municipal'];
  readonly textoMaisItem = 'Adicionar agente';
  readonly vazio = 'Nenhum agente cadastrado';
  readonly comAtividade = true;

  protected ler(bloco: any) {
    return lerAgentes(bloco);
  }
}
