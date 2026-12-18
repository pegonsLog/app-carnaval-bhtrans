import { Component, OnInit, NgZone } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { heroArrowLeft, heroPrinter, heroMap, heroCog6Tooth } from '@ng-icons/heroicons/outline';
import { BlocosService } from '../../services/blocos';
import { CapasService } from '../../services/capas';
import { AuthService } from '../../services/auth.service';
import { CroquisService } from '../../services/croquis.service';
import { Capa } from '../../interfaces/capa.interface';
import { lerReservasArea } from '../../interfaces/quantitativos.interface';
import {
  HORARIO_IMPLANTACAO_RESERVAS,
  LinhaSinalizacaoOS,
  MapaOS,
  TotalSinalizacaoOS,
  formatarNumeroOS,
  lerDataBloco,
  linhasSinalizacaoOS,
  mapasOS,
  normalizarNumeroOS,
  siglaGerencia,
  totaisSinalizacaoOS,
  vesperaDoDesfile,
} from '../../interfaces/ordem-servico.interface';

/**
 * Ordem de Serviço de sinalização do bloco (modelo do RPA do Carnaval 2027), com o mesmo
 * layout do documento do bloco (DOT). O número da OS é digitado aqui e gravado no bloco.
 */
@Component({
  selector: 'app-ordem-servico',
  imports: [CommonModule, NgIcon],
  viewProviders: [provideIcons({ heroArrowLeft, heroPrinter, heroMap, heroCog6Tooth })],
  templateUrl: './ordem-servico.html',
  // Usa os estilos do documento do bloco; o arquivo próprio só tem o que é da OS
  styleUrls: ['../documento-bloco/documento-bloco.scss', './ordem-servico.scss']
})
export class OrdemServicoComponent implements OnInit {
  readonly horarioImplantacao = HORARIO_IMPLANTACAO_RESERVAS;

  bloco: any = null;
  capa: Capa | null = null;
  sigla = '';
  linhas: LinhaSinalizacaoOS[] = [];
  totais: TotalSinalizacaoOS[] = [];
  mapas: MapaOS[] = [];
  temReservas = false;

  /** Texto do campo "Número da OS" e o valor gravado no bloco. */
  numeroDigitado = '';
  numeroGravado = '';
  salvandoNumero = false;
  mensagemNumero = '';
  erroNumero = false;

  isLoading = true;
  errorMessage = '';

  returnUrl: string | null = null;
  navigationState: any = null;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private blocosService: BlocosService,
    private capasService: CapasService,
    private authService: AuthService,
    private ngZone: NgZone,
    public croquisService: CroquisService
  ) {
    // Mesmo retorno do documento do bloco: volta para a tela de origem, se ela informou
    const navigation = this.router.getCurrentNavigation();
    const state = navigation?.extras?.state || history.state;

    if (state && state['returnUrl']) {
      this.returnUrl = state['returnUrl'];
      this.navigationState = state;
    }
  }

  ngOnInit() {
    const blocoId = this.route.snapshot.paramMap.get('id');
    if (blocoId) {
      this.carregarDados(blocoId);
    } else {
      this.errorMessage = 'ID do bloco não informado';
      this.isLoading = false;
    }
  }

  async carregarDados(blocoId: string) {
    try {
      const bloco = await this.blocosService.getBlocoPorId(blocoId);

      if (!bloco) {
        this.ngZone.run(() => {
          this.errorMessage = 'Bloco não encontrado';
          this.isLoading = false;
        });
        return;
      }

      // Capa (sigla da gerência) e croquis só dependem do bloco: carrega os dois juntos
      const [capa, croquis] = await Promise.all([
        this.buscarCapa(bloco.regional),
        this.croquisService.listarPorBloco(blocoId).catch((error) => {
          console.error('Erro ao carregar croquis:', error);
          return [];
        }),
      ]);

      this.ngZone.run(() => {
        this.bloco = bloco;
        this.capa = capa;
        this.sigla = siglaGerencia(capa);
        this.linhas = linhasSinalizacaoOS(bloco);
        this.totais = totaisSinalizacaoOS(bloco);
        this.temReservas = lerReservasArea(bloco).length > 0;
        this.mapas = mapasOS(croquis);
        this.numeroGravado = normalizarNumeroOS(bloco.numeroOS);
        this.numeroDigitado = this.numeroGravado;
        this.isLoading = false;
      });
    } catch (error: any) {
      console.error('Erro ao carregar dados:', error);
      this.ngZone.run(() => {
        this.errorMessage = 'Erro ao carregar dados do bloco';
        this.isLoading = false;
      });
    }
  }

  /** Capa da regional do bloco (a mesma usada no documento do bloco). */
  private async buscarCapa(regional: string): Promise<Capa | null> {
    const regionalBloco = regional?.trim().toLowerCase();
    if (!regionalBloco) return null;
    try {
      const capas = await this.capasService.getCapas();
      return capas.find((c: Capa) =>
        c.regionais?.some(r => r.trim().toLowerCase() === regionalBloco)
      ) || null;
    } catch (error) {
      console.error('Erro ao carregar capa:', error);
      return null;
    }
  }

  /** Quem pode editar (administrador e operador) digita e grava o número da OS. */
  get podeEditarNumero(): boolean {
    return this.authService.podeEditar;
  }

  /** Número mostrado no documento: o que está no campo, mesmo antes de gravar. */
  get numeroNoDocumento(): string {
    return formatarNumeroOS(this.numeroDigitado);
  }

  get numeroAlterado(): boolean {
    return normalizarNumeroOS(this.numeroDigitado) !== this.numeroGravado;
  }

  /** Ano do carnaval no título: o do desfile (ou o atual, se o bloco não tiver data). */
  get ano(): number {
    return (lerDataBloco(this.bloco?.dataDoDesfile) ?? new Date()).getFullYear();
  }

  get dataDoDesfile(): string {
    const data = lerDataBloco(this.bloco?.dataDoDesfile);
    return data ? data.toLocaleDateString('pt-BR') : '-';
  }

  /** Dia da implantação das reservas de área (véspera do desfile); vazio se não houver data. */
  get dataImplantacao(): string {
    const data = lerDataBloco(this.bloco?.dataDoDesfile);
    return data ? vesperaDoDesfile(data).toLocaleDateString('pt-BR') : '';
  }

  /** Aceita só dígitos no campo do número (até 4); o que não for dígito some na hora. */
  aoDigitarNumero(campo: HTMLInputElement) {
    const digitos = campo.value.replace(/\D/g, '').slice(0, 4);
    if (campo.value !== digitos) campo.value = digitos;
    this.numeroDigitado = digitos;
    this.mensagemNumero = '';
    this.erroNumero = false;
  }

  async salvarNumeroOS() {
    if (!this.bloco?.id || this.salvandoNumero || !this.numeroAlterado) return;
    const numero = normalizarNumeroOS(this.numeroDigitado);
    this.salvandoNumero = true;
    this.mensagemNumero = '';
    this.erroNumero = false;
    try {
      await this.blocosService.salvarNumeroOS(this.bloco.id, numero);
      this.ngZone.run(() => {
        this.numeroGravado = numero;
        this.numeroDigitado = numero;
        this.bloco = { ...this.bloco, numeroOS: numero };
        this.mensagemNumero = numero ? 'Número salvo.' : 'Número removido.';
      });
    } catch (error) {
      console.error('Erro ao salvar o número da OS:', error);
      this.ngZone.run(() => {
        this.mensagemNumero = 'Não foi possível salvar o número. Tente de novo.';
        this.erroNumero = true;
      });
    } finally {
      this.ngZone.run(() => (this.salvandoNumero = false));
    }
  }

  formatNumber(value: number | undefined): string {
    if (value === undefined || value === null) return '-';
    return value.toLocaleString('pt-BR');
  }

  voltar() {
    if (this.returnUrl && this.navigationState) {
      this.router.navigate([this.returnUrl], {
        state: {
          ...this.navigationState,
          fromDocumento: true
        }
      });
    } else if (this.authService.isLogado) {
      this.router.navigate(['/admin']);
    } else {
      this.router.navigate(['/consulta']);
    }
  }

  /** Botão "Croquis": administrador e operador (os perfis que abrem a tela de croquis). */
  get podeAbrirCroquis(): boolean {
    return this.authService.podeEditar && !!this.bloco?.id;
  }

  abrirCroquis() {
    if (this.bloco?.id) this.router.navigate(['/croquis', this.bloco.id]);
  }

  /** Lista de blocos filtrada por este bloco, com o modal de Ações aberto. */
  abrirAcoes() {
    if (!this.bloco?.id) return;
    const nome = (this.bloco.nomeDoBloco || '').trim();
    this.router.navigate(['/admin'], {
      queryParams: { abrirAcoes: this.bloco.id },
      ...(nome ? { state: { filtroNome: nome } } : {}),
    });
  }

  imprimir() {
    window.print();
  }
}
