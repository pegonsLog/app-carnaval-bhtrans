import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { heroArrowLeft, heroPlus, heroPencilSquare, heroTrash, heroMap } from '@ng-icons/heroicons/outline';
import { ConfirmModalComponent } from '../../components/confirm-modal/confirm-modal';
import { CroquisService } from '../../services/croquis.service';
import { Croqui, MAX_CROQUIS_POR_BLOCO } from '../../interfaces/croqui.interface';

/** Croquis de um bloco: lista, criação, edição e exclusão (perfil administrador). */
@Component({
  selector: 'app-croquis-bloco',
  imports: [NgIcon, ConfirmModalComponent],
  viewProviders: [provideIcons({ heroArrowLeft, heroPlus, heroPencilSquare, heroTrash, heroMap })],
  templateUrl: './croquis-bloco.html',
  styleUrl: './croquis-bloco.scss',
})
export class CroquisBlocoComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  protected croquisService = inject(CroquisService);

  readonly limite = MAX_CROQUIS_POR_BLOCO;
  readonly carregando = signal(true);
  readonly erro = signal('');
  readonly bloco = signal<any | null>(null);
  readonly croquis = signal<Croqui[]>([]);
  readonly paraExcluir = signal<Croqui | null>(null);
  readonly excluindo = signal(false);

  private blocoId = '';

  async ngOnInit(): Promise<void> {
    this.blocoId = this.route.snapshot.paramMap.get('blocoId') ?? '';
    await this.carregar();
  }

  private async carregar(): Promise<void> {
    this.carregando.set(true);
    this.erro.set('');
    try {
      const bloco = await this.croquisService.obterBloco(this.blocoId);
      if (!bloco) {
        this.erro.set('Bloco não encontrado.');
        return;
      }
      this.bloco.set(bloco);
      this.croquis.set(await this.croquisService.listarPorBloco(this.blocoId));
    } catch (e) {
      console.error('Erro ao carregar croquis:', e);
      this.erro.set('Não foi possível carregar os croquis.');
    } finally {
      this.carregando.set(false);
    }
  }

  get podeCriar(): boolean {
    return this.croquis().length < this.limite;
  }

  novo(): void {
    if (this.podeCriar) this.router.navigate(['/croquis', this.blocoId, 'novo']);
  }

  editar(croqui: Croqui): void {
    this.router.navigate(['/croquis', this.blocoId, croqui.id]);
  }

  async confirmarExclusao(): Promise<void> {
    const croqui = this.paraExcluir();
    if (!croqui) return;
    this.excluindo.set(true);
    try {
      await this.croquisService.excluir(croqui);
      this.croquis.update((lista) => lista.filter((c) => c.id !== croqui.id));
      this.paraExcluir.set(null);
    } catch (e) {
      console.error('Erro ao excluir croqui:', e);
      alert('Não foi possível excluir o croqui.');
    } finally {
      this.excluindo.set(false);
    }
  }

  voltar(): void {
    this.router.navigate(['/admin']);
  }

  formatarData(valor: any): string {
    if (!valor) return '-';
    try {
      const data = valor.toDate ? valor.toDate() : new Date(valor);
      if (!isNaN(data.getTime())) return data.toLocaleDateString('pt-BR');
    } catch {
      return String(valor);
    }
    return '-';
  }

  formatarDataHora(valor: any): string {
    if (!valor) return '-';
    const data = valor.toDate ? valor.toDate() : new Date(valor);
    if (isNaN(data.getTime())) return '-';
    return data.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
  }
}
