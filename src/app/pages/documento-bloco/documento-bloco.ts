import { Component, OnInit, NgZone, Injector } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { Storage, ref, getBytes } from '@angular/fire/storage';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { heroArrowLeft, heroPrinter, heroDocumentArrowDown, heroMap } from '@ng-icons/heroicons/outline';
import { BlocosService } from '../../services/blocos';
import { CapasService } from '../../services/capas';
import { AuthService } from '../../services/auth.service';
import { Capa } from '../../interfaces/capa.interface';
import { Croqui } from '../../interfaces/croqui.interface';
import { CroquisService } from '../../services/croquis.service';
import {
  ORDEM_QUANTITATIVOS,
  Quantitativo,
  TIPOS_QUANTITATIVO,
  TipoQuantitativo,
  lerQuantitativos,
  totalQuantitativos,
} from '../../interfaces/quantitativos.interface';

@Component({
  selector: 'app-documento-bloco',
  imports: [CommonModule, NgIcon],
  viewProviders: [provideIcons({ heroArrowLeft, heroPrinter, heroDocumentArrowDown, heroMap })],
  templateUrl: './documento-bloco.html',
  styleUrl: './documento-bloco.scss'
})
export class DocumentoBlocoComponent implements OnInit {
  bloco: any = null;
  capa: Capa | null = null;
  parsedMymaps: any = { titulo: '', secoes: [] };
  markdownContent = '';
  mapEmbedUrl = '';
  safeMapUrl: SafeResourceUrl | null = null;
  croquis: Croqui[] = [];
  exportandoDocx = false;

  isLoading = true;
  errorMessage = '';
  
  returnUrl: string | null = null;
  navigationState: any = null;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private blocosService: BlocosService,
    private capasService: CapasService,
    private injector: Injector,
    private authService: AuthService,
    private storage: Storage,
    private ngZone: NgZone,
    private sanitizer: DomSanitizer,
    public croquisService: CroquisService
  ) {
    // Captura o estado da navegação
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
      // Carrega o bloco
      this.bloco = await this.blocosService.getBlocoPorId(blocoId);

      if (!this.bloco) {
        this.errorMessage = 'Bloco não encontrado';
        this.isLoading = false;
        return;
      }

      // Capa, dados do MyMaps e croquis só dependem do bloco: carrega tudo junto
      // (uma leitura não espera a outra; no celular isso economiza cerca de 1 s)
      await Promise.all([
        this.carregarCapa(),
        this.bloco.percursoUrl ? this.carregarMymaps() : Promise.resolve(),
        this.croquisService.listarPorBloco(blocoId)
          // Só os croquis marcados para entrar no documento
          .then((croquis) => (this.croquis = croquis.filter((c) => c.noDocumento !== false)))
          .catch((error) => console.error('Erro ao carregar croquis:', error)),
      ]);

      // Usa a URL de embed do My Maps salva no bloco (prioridade)
      if (this.bloco.myMapsEmbedUrl) {
        this.mapEmbedUrl = this.bloco.myMapsEmbedUrl;
        this.safeMapUrl = this.sanitizer.bypassSecurityTrustResourceUrl(this.bloco.myMapsEmbedUrl);
      }

      this.ngZone.run(() => {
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

  async carregarCapa() {
    try {
      const capas = await this.capasService.getCapas();
      const regionalBloco = this.bloco.regional?.trim().toLowerCase();

      if (regionalBloco) {
        this.capa = capas.find((c: Capa) =>
          c.regionais?.some(r => r.trim().toLowerCase() === regionalBloco)
        ) || null;
      }
    } catch (error) {
      console.error('Erro ao carregar capa:', error);
    }
  }

  async carregarMymaps() {
    try {
      const storagePath = this.extrairPathDoStorage(this.bloco.percursoUrl);
      if (storagePath) {
        const storageRef = ref(this.storage, storagePath);
        const bytes = await getBytes(storageRef);
        const decoder = new TextDecoder('utf-8');
        this.markdownContent = decoder.decode(bytes);
        this.parsedMymaps = this.parseMarkdown(this.markdownContent);
      }
    } catch (error) {
      console.error('Erro ao carregar MyMaps:', error);
    }
  }

  private extrairPathDoStorage(url: string): string | null {
    try {
      const match = url.match(/\/o\/([^?]+)/);
      if (match) {
        return decodeURIComponent(match[1]);
      }
    } catch {
      return null;
    }
    return null;
  }

  private parseMarkdown(md: string): any {
    const data: any = { titulo: '', secoes: [], mapUrl: '' };
    const lines = md.split('\n');
    let currentSection: any = null;
    let currentPlacemark: any = null;
    let placemarks: any[] = []; // Lista de placemarks com name e description

    for (let i = 0; i < lines.length; i++) {
      const trimmed = lines[i].trim();

      // Título principal (# )
      if (trimmed.startsWith('# ') && !trimmed.startsWith('## ') && !trimmed.startsWith('### ')) {
        data.titulo = trimmed.substring(2).trim();
        continue;
      }

      // Seção/Pasta (## )
      if (trimmed.startsWith('## ') && !trimmed.startsWith('### ')) {
        // Finaliza placemark anterior
        if (currentPlacemark && currentSection) {
          placemarks.push(currentPlacemark);
        }
        currentPlacemark = null;

        // Finaliza seção anterior
        if (currentSection) {
          currentSection.placemarks = this.agruparPlacemarks(placemarks);
          currentSection.totalItens = placemarks.length;
          data.secoes.push(currentSection);
        }

        const tituloSecao = trimmed.substring(3).trim();

        // Ignora a pasta "Ícone" e variações
        if (this.isPastaIgnorada(tituloSecao)) {
          currentSection = null;
          placemarks = [];
          continue;
        }

        currentSection = {
          titulo: tituloSecao,
          placemarks: [],
          contagem: [],
          exibirContagem: this.isPastaComContagem(tituloSecao)
        };
        placemarks = [];
        continue;
      }

      // Placemark (### ) - inicia novo placemark
      if (trimmed.startsWith('### ') && currentSection) {
        // Salva placemark anterior se existir
        if (currentPlacemark) {
          placemarks.push(currentPlacemark);
        }

        const nomeItem = trimmed.substring(4).trim();
        currentPlacemark = {
          name: nomeItem,
          description: []
        };
        continue;
      }

      // Coleta descrição do placemark atual (linhas que começam com - ** ou texto simples)
      if (currentPlacemark && trimmed) {
        // Linhas de descrição (formato: - **Label:** Valor)
        if (trimmed.startsWith('- **')) {
          currentPlacemark.description.push(trimmed);
        } else if (!trimmed.startsWith('#') && !trimmed.startsWith('[')) {
          // Texto simples que não é título nem link
          currentPlacemark.description.push(trimmed);
        }
      }

      // Busca links no formato markdown [texto](url)
      const linkMatch = trimmed.match(/\[([^\]]+)\]\(([^)]+)\)/);
      if (linkMatch) {
        const url = linkMatch[2];
        if (this.isGoogleMapsUrl(url) && !data.mapUrl) {
          data.mapUrl = url;
          this.convertToEmbedUrl(url);
        }
      }

      // Busca URLs diretas do Google Maps
      if (!linkMatch && this.isGoogleMapsUrl(trimmed) && !data.mapUrl) {
        data.mapUrl = trimmed;
        this.convertToEmbedUrl(trimmed);
      }
    }

    // Finaliza último placemark
    if (currentPlacemark && currentSection) {
      placemarks.push(currentPlacemark);
    }

    // Finaliza última seção
    if (currentSection) {
      currentSection.placemarks = this.agruparPlacemarks(placemarks);
      currentSection.totalItens = placemarks.length;
      data.secoes.push(currentSection);
    }

    return data;
  }

  private agruparPlacemarks(placemarks: any[]): any[] {
    const grupos: { [key: string]: { name: string; quantidade: number; descriptions: string[][] } } = {};

    for (const p of placemarks) {
      const nomeNormalizado = p.name.trim();
      if (!grupos[nomeNormalizado]) {
        grupos[nomeNormalizado] = {
          name: nomeNormalizado,
          quantidade: 0,
          descriptions: []
        };
      }
      grupos[nomeNormalizado].quantidade++;
      if (p.description && p.description.length > 0) {
        grupos[nomeNormalizado].descriptions.push(p.description);
      }
    }

    // Converte para array e ordena por quantidade (maior primeiro)
    return Object.values(grupos).sort((a, b) => b.quantidade - a.quantidade);
  }

  private contarItens(nomes: string[]): { nome: string; quantidade: number }[] {
    const contagem: { [key: string]: number } = {};

    for (const nome of nomes) {
      const nomeNormalizado = nome.trim();
      if (nomeNormalizado) {
        contagem[nomeNormalizado] = (contagem[nomeNormalizado] || 0) + 1;
      }
    }

    // Converte para array e ordena por quantidade (maior primeiro)
    return Object.entries(contagem)
      .map(([nome, quantidade]) => ({ nome, quantidade }))
      .sort((a, b) => b.quantidade - a.quantidade);
  }

  private isGoogleMapsUrl(url: string): boolean {
    return url.includes('google.com/maps') ||
      url.includes('goo.gl/maps') ||
      url.includes('maps.google.com');
  }

  private isPastaIgnorada(titulo: string): boolean {
    const tituloLower = titulo.toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, ''); // Remove acentos

    const pastasIgnoradas = ['icone', 'icones', 'icon', 'icons', 'evento', 'dados gerais'];
    return pastasIgnoradas.some(pasta => tituloLower.includes(pasta));
  }

  private isPastaComContagem(titulo: string): boolean {
    const tituloLower = titulo.toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, ''); // Remove acentos

    const pastasComContagem = ['presencas', 'presenca', 'sinalizacao', 'fechamentos', 'fechamento'];
    return pastasComContagem.some(pasta => tituloLower.includes(pasta));
  }

  private convertToEmbedUrl(url: string): void {
    // Converte URL do Google My Maps para embed
    let embedUrl = url;

    // Formato: https://www.google.com/maps/d/u/0/viewer?mid=xxx
    // Para: https://www.google.com/maps/d/u/0/embed?mid=xxx
    if (url.includes('/viewer?')) {
      embedUrl = url.replace('/viewer?', '/embed?');
    } else if (url.includes('/edit?')) {
      embedUrl = url.replace('/edit?', '/embed?');
    } else if (url.includes('/maps/d/') && !url.includes('/embed?')) {
      // Se é um link do My Maps mas não tem viewer nem edit, adiciona embed
      embedUrl = url.replace(/\/maps\/d\/([^/]+)\//, '/maps/d/$1/embed?');
    }

    this.mapEmbedUrl = embedUrl;
    // Cria URL segura para o iframe
    this.safeMapUrl = this.sanitizer.bypassSecurityTrustResourceUrl(embedUrl);
  }

  voltar() {
    // Se tem URL de retorno e estado, volta para a página de origem com estado preservado
    if (this.returnUrl && this.navigationState) {
      this.router.navigate([this.returnUrl], {
        state: {
          ...this.navigationState,
          fromDocumento: true
        }
      });
    } else if (this.authService.isLogado) {
      // Se usuário está logado, volta para a lista de blocos (admin)
      this.router.navigate(['/admin']);
    } else {
      // Se não está logado, volta para a busca pública
      this.router.navigate(['/']);
    }
  }

  /** Botão "Croquis": só administradores (a tela de croquis exige esse perfil). */
  get podeAbrirCroquis(): boolean {
    return this.authService.isAdmin && !!this.bloco?.id;
  }

  abrirCroquis() {
    if (this.bloco?.id) this.router.navigate(['/croquis', this.bloco.id]);
  }

  imprimir() {
    window.print();
  }

  async exportarDocx() {
    if (!this.bloco || this.exportandoDocx) return;
    this.exportandoDocx = true;
    try {
      const croquis = this.croquis.length > 0
        ? await this.croquisService.carregarImagens(this.bloco.id)
        : [];
      // A biblioteca do DOCX (~350 KB) só é baixada quando alguém exporta
      const { DocxExportService } = await import('../../services/docx-export.service');
      await this.injector.get(DocxExportService).exportarDocumento(this.bloco, this.capa, this.parsedMymaps, croquis);
    } catch (error) {
      console.error('Erro ao exportar DOCX:', error);
    } finally {
      this.exportandoDocx = false;
    }
  }

  formatDate(value: any): string {
    if (!value) return '-';
    try {
      const date = value.toDate ? value.toDate() : new Date(value);
      if (!isNaN(date.getTime())) {
        return date.toLocaleDateString('pt-BR');
      }
    } catch {
      return String(value);
    }
    return '-';
  }

  formatBoolean(value: boolean | undefined): string {
    if (value === undefined || value === null) return '-';
    return value ? 'Sim' : 'Não';
  }

  formatArray(value: any[]): string {
    if (!value || !Array.isArray(value) || value.length === 0) return '-';
    return value.join(', ');
  }

  formatNumber(value: number | undefined): string {
    if (value === undefined || value === null) return '-';
    return value.toLocaleString('pt-BR');
  }

  /** Quantitativos com itens, na ordem do documento (fechamentos, reservas, agentes, faixas). */
  get quantitativos(): { tipo: TipoQuantitativo; itens: Quantitativo[]; total: number }[] {
    if (!this.bloco) return [];
    return ORDEM_QUANTITATIVOS.map((campo) => {
      const itens = lerQuantitativos(this.bloco, campo);
      return { tipo: TIPOS_QUANTITATIVO[campo], itens, total: totalQuantitativos(itens) };
    }).filter((q) => q.itens.length > 0);
  }

  getTotalAgentes(): number {
    if (!this.bloco?.agentes) return 0;
    return this.bloco.agentes.reduce((total: number, item: any) => total + (item.quantidade || 0), 0);
  }

  getTotalSinalizacoes(): number {
    if (!this.bloco?.sinalizacoes) return 0;
    return this.bloco.sinalizacoes.reduce((total: number, item: any) => total + (item.quantidade || 0), 0);
  }

  formatarDataCapa(data: any): string {
    if (!data) return '';
    if (typeof data === 'string') return data;
    // Firestore Timestamp
    if (data.toDate) {
      const d = data.toDate();
      return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
    }
    // Date object
    if (data instanceof Date) {
      return `${String(data.getDate()).padStart(2, '0')}/${String(data.getMonth() + 1).padStart(2, '0')}/${data.getFullYear()}`;
    }
    return String(data);
  }

  formatDescriptionLine(linha: string): string {
    // Converte markdown bold **texto** para HTML <strong>
    return linha
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/^- /, '');
  }
}
