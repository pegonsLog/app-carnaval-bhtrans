import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  heroArrowRight,
  heroArrowUpTray,
  heroCalendarDays,
  heroChartBar,
  heroClock,
  heroDocumentText,
  heroFolderOpen,
  heroGlobeAlt,
  heroMap,
  heroMapPin,
  heroPencilSquare,
  heroRectangleStack,
  heroTicket,
  heroUsers,
} from '@ng-icons/heroicons/outline';
import { AuthService } from '../../services/auth.service';
import { BlocosService } from '../../services/blocos';
import { CroquisService } from '../../services/croquis.service';
import { DocumentosListComponent } from '../../components/documentos-list/documentos-list';

interface StatusResumo {
  nome: string;
  total: number;
  percentual: number;
  cor: string;
  naLista: boolean;
}

interface ProximoDesfile {
  id: string;
  nome: string;
  regional: string;
  concentracao: string;
  data: Date;
}

interface Atalho {
  titulo: string;
  descricao: string;
  icone: string;
  cor: string;
  rota?: string;
  acao?: () => void;
}

/** Status que aparecem na lista de blocos (mesma regra de blocos-list). */
const STATUS_DA_LISTA = ['APROVADO', 'ALTERADO'];

const DIA_MS = 24 * 60 * 60 * 1000;

/** Página inicial de quem está logado: números do carnaval e atalhos. */
@Component({
  selector: 'app-home',
  imports: [RouterLink, NgIcon, DocumentosListComponent],
  viewProviders: [
    provideIcons({
      heroArrowRight,
      heroArrowUpTray,
      heroCalendarDays,
      heroChartBar,
      heroClock,
      heroDocumentText,
      heroFolderOpen,
      heroGlobeAlt,
      heroMap,
      heroMapPin,
      heroPencilSquare,
      heroRectangleStack,
      heroTicket,
      heroUsers,
    }),
  ],
  templateUrl: './home.html',
  styleUrl: './home.scss',
})
export class HomeComponent implements OnInit {
  protected readonly auth = inject(AuthService);
  private readonly blocosService = inject(BlocosService);
  private readonly croquisService = inject(CroquisService);
  private readonly router = inject(Router);

  readonly carregando = signal(true);
  readonly erro = signal('');
  readonly mostrarDocumentos = signal(false);

  /** Blocos que o usuário pode ver (todos os status). */
  private readonly blocos = signal<any[]>([]);
  private readonly comCroqui = signal<Set<string>>(new Set());

  /** Blocos da lista: aprovados ou alterados. */
  readonly lista = computed(() =>
    this.blocos().filter((b) => STATUS_DA_LISTA.includes(this.status(b))),
  );
  readonly totalCadastrados = computed(() => this.blocos().length);
  readonly totalLista = computed(() => this.lista().length);
  readonly totalComMapa = computed(
    () => this.lista().filter((b) => b.myMapsEmbedUrl || b.percursoUrl).length,
  );
  readonly totalComCroqui = computed(() => {
    const ids = this.comCroqui();
    return this.lista().filter((b) => ids.has(b.id)).length;
  });

  readonly porStatus = computed<StatusResumo[]>(() => {
    const total = this.blocos().length || 1;
    const contagem = new Map<string, number>();
    for (const b of this.blocos()) {
      const s = this.status(b) || 'SEM STATUS';
      contagem.set(s, (contagem.get(s) ?? 0) + 1);
    }
    return [...contagem.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([nome, qtd]) => ({
        nome: this.capitalizar(nome),
        total: qtd,
        percentual: Math.round((qtd / total) * 1000) / 10,
        cor: this.corDoStatus(nome),
        naLista: STATUS_DA_LISTA.includes(nome),
      }));
  });

  /** Desfiles de hoje em diante, do mais próximo para o mais distante. */
  readonly proximos = computed<ProximoDesfile[]>(() => {
    const hoje = this.inicioDoDia(new Date()).getTime();
    return this.lista()
      .map((b) => ({ b, data: this.paraData(b.dataDoDesfile) }))
      .filter((x): x is { b: any; data: Date } => !!x.data && x.data.getTime() >= hoje)
      .sort((a, b) => a.data.getTime() - b.data.getTime())
      .map(({ b, data }) => ({
        id: b.id,
        nome: (b.nomeDoBloco || 'Sem nome').trim(),
        regional: (b.regional || '').trim(),
        concentracao: (b.horarioDeconcentracao || '').toString().trim(),
        data,
      }));
  });
  readonly proximosVisiveis = computed(() => this.proximos().slice(0, 6));

  /** Dias até o próximo desfile (0 = hoje). */
  readonly diasParaProximo = computed(() => {
    const primeiro = this.proximos()[0];
    if (!primeiro) return null;
    const hoje = this.inicioDoDia(new Date()).getTime();
    return Math.round((this.inicioDoDia(primeiro.data).getTime() - hoje) / DIA_MS);
  });
  readonly blocosNoProximoDia = computed(() => {
    const primeiro = this.proximos()[0];
    if (!primeiro) return 0;
    const dia = this.inicioDoDia(primeiro.data).getTime();
    return this.proximos().filter((p) => this.inicioDoDia(p.data).getTime() === dia).length;
  });

  readonly anoCarnaval = computed(
    () => this.proximos()[0]?.data.getFullYear() ?? new Date().getFullYear(),
  );

  readonly atalhos = computed<Atalho[]>(() => {
    const a = this.auth;
    const lista: Atalho[] = [];
    if (a.podeEditar || a.isVisualizador) {
      lista.push({ titulo: 'Blocos', descricao: 'Lista, mapas, croquis e documentos dos blocos', icone: 'heroRectangleStack', cor: 'indigo', rota: '/admin' });
    }
    if (a.podeEditar) {
      lista.push({ titulo: 'Capas DOT', descricao: 'Capas dos documentos por regional', icone: 'heroDocumentText', cor: 'violet', rota: '/capas' });
    }
    if (a.isAdmin) {
      lista.push(
        { titulo: 'Importar Planilha', descricao: 'Atualizar os blocos a partir da planilha', icone: 'heroArrowUpTray', cor: 'emerald', rota: '/importar' },
        { titulo: 'Linhas TC', descricao: 'Linhas de transporte coletivo desviadas', icone: 'heroMapPin', cor: 'amber', rota: '/linhas-tc' },
        { titulo: 'Usuários', descricao: 'Matrículas e perfis de acesso', icone: 'heroUsers', cor: 'sky', rota: '/usuarios' },
      );
    }
    lista.push(
      { titulo: 'DOTs Antigos', descricao: 'Documentos de anos anteriores', icone: 'heroFolderOpen', cor: 'rose', acao: () => this.mostrarDocumentos.set(true) },
      { titulo: 'Consulta Pública', descricao: 'Busca de blocos e linhas aberta a todos', icone: 'heroGlobeAlt', cor: 'slate', rota: '/consulta' },
    );
    return lista;
  });

  async ngOnInit(): Promise<void> {
    try {
      const [blocos, comCroqui] = await Promise.all([
        this.blocosService.getBlocos(),
        this.croquisService.blocosComCroqui().catch((e) => {
          console.error('Erro ao carregar croquis:', e);
          return new Set<string>();
        }),
      ]);
      this.blocos.set(this.filtrarPorArea(blocos));
      this.comCroqui.set(comCroqui);
    } catch (e) {
      console.error('Erro ao carregar o painel:', e);
      this.erro.set('Não foi possível carregar os números do carnaval.');
    } finally {
      this.carregando.set(false);
    }
  }

  get saudacao(): string {
    const hora = new Date().getHours();
    if (hora < 12) return 'Bom dia';
    if (hora < 18) return 'Boa tarde';
    return 'Boa noite';
  }

  get perfil(): string {
    if (this.auth.isAdmin) return 'Administrador';
    if (this.auth.isOperador) return 'Operador';
    if (this.auth.isVisualizador) return 'Visualizador';
    return this.auth.usuarioLogado?.perfil || '';
  }

  get hojeExtenso(): string {
    return new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  }

  get textoArea(): string {
    if (this.auth.isOperador && this.auth.filtraPorArea) {
      return `Regionais: ${this.auth.regionaisDaArea.join(', ')}`;
    }
    return '';
  }

  percentual(parte: number, total: number): number {
    return total ? Math.round((parte / total) * 100) : 0;
  }

  textoDias(dias: number): string {
    if (dias === 0) return 'hoje';
    if (dias === 1) return 'amanhã';
    return `em ${dias} dias`;
  }

  dia(data: Date): string {
    return String(data.getDate()).padStart(2, '0');
  }

  mes(data: Date): string {
    return data.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');
  }

  diaDaSemana(data: Date): string {
    return data.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '');
  }

  dataCurta(data: Date): string {
    return data.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  }

  abrirAtalho(atalho: Atalho): void {
    if (atalho.acao) atalho.acao();
    else if (atalho.rota) this.router.navigate([atalho.rota]);
  }

  abrirDocumento(id: string): void {
    this.router.navigate(['/documento', id], { state: { returnUrl: '/home' } });
  }

  /** Mesma regra da lista de blocos: operador com área vê só as regionais dela. */
  private filtrarPorArea(blocos: any[]): any[] {
    if (this.auth.isOperador && this.auth.filtraPorArea) {
      const regionais = this.auth.regionaisDaArea.map((r) => r.toLowerCase());
      return blocos.filter((b) => regionais.includes((b.regional || '').toLowerCase()));
    }
    return blocos;
  }

  private status(bloco: any): string {
    return (bloco.statusDoDesfile || '').toString().toUpperCase().trim();
  }

  private corDoStatus(status: string): string {
    if (status.startsWith('APROVAD')) return 'emerald';
    if (status.startsWith('ALTERAD')) return 'sky';
    if (status.startsWith('CANCELAD') || status.startsWith('INDEFERID') || status.startsWith('REPROVAD')) return 'rose';
    if (status.includes('ANÁLISE') || status.includes('ANALISE') || status.startsWith('PENDENT')) return 'amber';
    return 'indigo';
  }

  private capitalizar(texto: string): string {
    return texto.toLowerCase().replace(/(^|\s)\S/g, (l) => l.toUpperCase());
  }

  private paraData(valor: any): Date | null {
    if (!valor) return null;
    const data = valor.toDate ? valor.toDate() : new Date(valor);
    return isNaN(data.getTime()) ? null : data;
  }

  private inicioDoDia(data: Date): Date {
    return new Date(data.getFullYear(), data.getMonth(), data.getDate());
  }
}
