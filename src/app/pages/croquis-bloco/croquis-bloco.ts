import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { heroArrowLeft, heroPlus, heroPencilSquare, heroTrash, heroMap, heroDocumentDuplicate, heroDocumentText, heroClipboardDocumentList, heroCog6Tooth } from '@ng-icons/heroicons/outline';
import { ConfirmModalComponent } from '../../components/confirm-modal/confirm-modal';
import { CroquisService } from '../../services/croquis.service';
import { Croqui, MAX_CROQUIS_POR_BLOCO } from '../../interfaces/croqui.interface';

/** Croquis de um bloco: lista, criação, edição e exclusão (perfil administrador). */
@Component({
  selector: 'app-croquis-bloco',
  imports: [NgIcon, ConfirmModalComponent],
  viewProviders: [provideIcons({ heroArrowLeft, heroPlus, heroPencilSquare, heroTrash, heroMap, heroDocumentDuplicate, heroDocumentText, heroClipboardDocumentList, heroCog6Tooth })],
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
  /** ID do croqui cuja marcação "entra no documento" está sendo gravada. */
  readonly alterandoDocumento = signal<string | null>(null);
  readonly totalNoDocumento = computed(() => this.croquis().filter((c) => c.noDocumento !== false).length);
  /** ID do croqui que está sendo duplicado. */
  readonly duplicando = signal<string | null>(null);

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

  /** Marca se o croqui entra no documento do bloco (página, PDF e DOCX). */
  async alternarNoDocumento(croqui: Croqui, caixa: HTMLInputElement): Promise<void> {
    const noDocumento = caixa.checked;
    this.alterandoDocumento.set(croqui.id!);
    try {
      await this.croquisService.definirNoDocumento(croqui.id!, noDocumento);
      this.croquis.update((lista) => lista.map((c) => (c.id === croqui.id ? { ...c, noDocumento } : c)));
    } catch (e) {
      console.error('Erro ao alterar o croqui:', e);
      alert('Não foi possível alterar o croqui.');
      // Volta a caixa ao estado salvo
      caixa.checked = !noDocumento;
    } finally {
      this.alterandoDocumento.set(null);
    }
  }

  /** Cria uma cópia do croqui (fica no fim da lista, com "(cópia)" no nome). */
  async duplicar(croqui: Croqui): Promise<void> {
    if (!this.podeCriar || this.duplicando()) return;
    this.duplicando.set(croqui.id!);
    try {
      await this.croquisService.duplicar(croqui, this.nomeDaCopia(croqui.nome));
      this.croquis.set(await this.croquisService.listarPorBloco(this.blocoId));
    } catch (e: any) {
      console.error('Erro ao duplicar croqui:', e);
      alert(e?.message || 'Não foi possível duplicar o croqui.');
    } finally {
      this.duplicando.set(null);
    }
  }

  /** "Desvios" → "Desvios (cópia)"; se já existir, "Desvios (cópia 2)" e assim por diante. */
  private nomeDaCopia(nome: string): string {
    const base = (nome || 'Croqui').replace(/\s*\(cópia(?: \d+)?\)$/, '').trim();
    const usados = new Set(this.croquis().map((c) => c.nome));
    let candidato = `${base} (cópia)`;
    for (let n = 2; usados.has(candidato); n++) candidato = `${base} (cópia ${n})`;
    return candidato.slice(0, 80);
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

  /** Abre o documento do bloco; o "Voltar" do documento retorna para esta tela. */
  abrirDocumento(): void {
    const url = `/croquis/${this.blocoId}`;
    this.router.navigate(['/documento', this.blocoId], { state: { returnUrl: url } });
  }

  /** Abre a ordem de serviço do bloco; o "Voltar" dela retorna para esta tela. */
  abrirOrdemServico(): void {
    const url = `/croquis/${this.blocoId}`;
    this.router.navigate(['/ordem-servico', this.blocoId], { state: { returnUrl: url } });
  }
  /** Vai para a lista de blocos, filtrada por este bloco, com o modal de Ações aberto. */
  abrirAcoes(): void {
    const nome = (this.bloco()?.nomeDoBloco || '').trim();
    this.router.navigate(['/admin'], {
      queryParams: { abrirAcoes: this.blocoId },
      ...(nome ? { state: { filtroNome: nome } } : {}),
    });
  }
  /** Volta para a lista de blocos já filtrada pelo nome deste bloco. */
  voltar(): void {
    const nome = (this.bloco()?.nomeDoBloco || '').trim();
    this.router.navigate(['/admin'], nome ? { state: { filtroNome: nome } } : {});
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
