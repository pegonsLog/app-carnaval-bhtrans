import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { heroArrowLeft, heroPlus, heroPencilSquare, heroTrash, heroMap, heroDocumentDuplicate, heroDocumentText, heroClipboardDocumentList, heroCog6Tooth, heroArrowsRightLeft, heroNoSymbol, heroSquare3Stack3d, heroUserGroup, heroFlag } from '@ng-icons/heroicons/outline';
import { Firestore, doc, updateDoc } from '@angular/fire/firestore';
import { ConfirmModalComponent } from '../../components/confirm-modal/confirm-modal';
import { CrudDesviosComponent } from '../../components/crud-desvios/crud-desvios';
import { CrudFechamentosComponent } from '../../components/crud-fechamentos/crud-fechamentos';
import { CrudReservaAreaComponent } from '../../components/crud-reserva-area/crud-reserva-area';
import { CrudAgentesComponent } from '../../components/crud-agentes/crud-agentes';
import { CrudFaixaTecidoComponent } from '../../components/crud-faixa-tecido/crud-faixa-tecido';
import { BlocosService } from '../../services/blocos';
import { CroquisService } from '../../services/croquis.service';
import { Croqui, MAX_CROQUIS_POR_BLOCO } from '../../interfaces/croqui.interface';

/** Dados operacionais do bloco, editados nos modais desta página. */
type TipoOperacional = 'desvios' | 'fechamentos' | 'reservasArea' | 'agentes' | 'faixasTecido';

/**
 * Croquis de um bloco (lista, criação, edição e exclusão) e os dados operacionais dele
 * (desvios, fechamentos, reservas de área, agentes e faixas de pano). Administrador e operador.
 */
@Component({
  selector: 'app-croquis-bloco',
  imports: [NgIcon, ConfirmModalComponent, CrudDesviosComponent, CrudFechamentosComponent, CrudReservaAreaComponent, CrudAgentesComponent, CrudFaixaTecidoComponent],
  viewProviders: [provideIcons({ heroArrowLeft, heroPlus, heroPencilSquare, heroTrash, heroMap, heroDocumentDuplicate, heroDocumentText, heroClipboardDocumentList, heroCog6Tooth, heroArrowsRightLeft, heroNoSymbol, heroSquare3Stack3d, heroUserGroup, heroFlag })],
  templateUrl: './croquis-bloco.html',
  styleUrl: './croquis-bloco.scss',
})
export class CroquisBlocoComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  protected croquisService = inject(CroquisService);
  private firestore = inject(Firestore);
  private blocosService = inject(BlocosService);

  readonly operacionais: { tipo: TipoOperacional; titulo: string; icone: string }[] = [
    { tipo: 'desvios', titulo: 'Desvios', icone: 'heroArrowsRightLeft' },
    { tipo: 'fechamentos', titulo: 'Fechamentos', icone: 'heroNoSymbol' },
    { tipo: 'reservasArea', titulo: 'Reservas de Área', icone: 'heroSquare3Stack3d' },
    { tipo: 'agentes', titulo: 'Agentes', icone: 'heroUserGroup' },
    { tipo: 'faixasTecido', titulo: 'Faixas de Pano', icone: 'heroFlag' },
  ];
  /** Modal de dados operacionais aberto (null = nenhum). */
  readonly operacionalAberto = signal<TipoOperacional | null>(null);
  readonly salvandoOperacional = signal(false);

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

  /** "3 cadastrados", "1 cadastrado" ou "Nenhum cadastrado". */
  quantidade(tipo: TipoOperacional): string {
    const lista = this.bloco()?.[tipo];
    const n = Array.isArray(lista) ? lista.length : 0;
    return n === 0 ? 'Nenhum cadastrado' : n === 1 ? '1 cadastrado' : `${n} cadastrados`;
  }

  abrirOperacional(tipo: TipoOperacional): void {
    this.operacionalAberto.set(tipo);
  }

  fecharOperacional(): void {
    if (!this.salvandoOperacional()) this.operacionalAberto.set(null);
  }

  /** Grava o campo no bloco; o modal só fecha se a gravação der certo. */
  async salvarOperacional(dados: Partial<Record<TipoOperacional, unknown[]>>): Promise<void> {
    if (!this.blocoId || this.salvandoOperacional()) return;
    this.salvandoOperacional.set(true);
    try {
      await updateDoc(doc(this.firestore, 'blocos', this.blocoId), dados);
      this.blocosService.invalidarCache();
      this.bloco.update((b) => ({ ...b, ...dados }));
      this.operacionalAberto.set(null);
    } catch (e: any) {
      console.error('Erro ao salvar dados operacionais:', e);
      alert(`Erro ao salvar: ${e?.message || e}`);
    } finally {
      this.salvandoOperacional.set(false);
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
