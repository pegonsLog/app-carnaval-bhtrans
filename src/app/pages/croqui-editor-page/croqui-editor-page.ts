import { Component, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { Location } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { CroquiEditorComponent, type CroquiSalvo } from '../../croquis/editor/croqui-editor';
import type { SavedCroqui } from '../../croquis/editor/croqui.store';
import { CroquisService } from '../../services/croquis.service';
import { BibliotecaCroquiService } from '../../services/biblioteca-croqui.service';
import { MAX_CROQUIS_POR_BLOCO } from '../../interfaces/croqui.interface';

/** Página do editor de croquis de um bloco: /croquis/:blocoId/:croquiId ("novo" = croqui novo). */
@Component({
  selector: 'app-croqui-editor-page',
  imports: [CroquiEditorComponent],
  templateUrl: './croqui-editor-page.html',
  styleUrl: './croqui-editor-page.scss',
})
export class CroquiEditorPageComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private location = inject(Location);
  private croquisService = inject(CroquisService);
  /** Biblioteca de objetos, a mesma para todos os croquis. */
  readonly biblioteca = inject(BibliotecaCroquiService);

  private readonly editor = viewChild(CroquiEditorComponent);

  readonly carregando = signal(true);
  readonly erro = signal('');
  readonly inicial = signal<SavedCroqui | null>(null);
  readonly nomeInicial = signal('Croqui 1');
  /** Croquis que o bloco já tem gravados (inclui o aberto, depois de salvo). */
  private readonly existentes = signal(0);
  /** Quantos croquis ainda cabem no bloco. */
  readonly vagas = computed(() => Math.max(0, MAX_CROQUIS_POR_BLOCO - this.existentes()));

  private blocoId = '';
  /** ID do croqui; fica definido depois do primeiro salvamento de um croqui novo. */
  private croquiId: string | null = null;

  /** Função passada ao editor (arrow function para manter o `this`). */
  readonly salvar = async (croqui: CroquiSalvo): Promise<void> => {
    const id = await this.croquisService.salvar({
      id: this.croquiId ?? undefined,
      blocoId: this.blocoId,
      nome: croqui.nome,
      dados: croqui.dados,
      imagem: croqui.imagem.blob,
      larguraImagem: croqui.imagem.width,
      alturaImagem: croqui.imagem.height,
    });
    if (!this.croquiId) {
      this.croquiId = id;
      this.existentes.update((n) => n + 1);
      // Troca "novo" pelo ID na barra de endereço sem recarregar o editor
      this.location.replaceState(`/croquis/${this.blocoId}/${id}`);
    }
  };

  /** Cria um croqui novo no bloco, sem mexer no croqui aberto (importação de KMZ). */
  readonly salvarNovo = async (croqui: CroquiSalvo): Promise<void> => {
    await this.croquisService.salvar({
      blocoId: this.blocoId,
      nome: croqui.nome,
      dados: croqui.dados,
      imagem: croqui.imagem.blob,
      larguraImagem: croqui.imagem.width,
      alturaImagem: croqui.imagem.height,
    });
    this.existentes.update((n) => n + 1);
  };

  async ngOnInit(): Promise<void> {
    this.blocoId = this.route.snapshot.paramMap.get('blocoId') ?? '';
    const croquiParam = this.route.snapshot.paramMap.get('croquiId') ?? 'novo';
    try {
      const bloco = await this.croquisService.obterBloco(this.blocoId);
      if (!bloco) {
        this.erro.set('Bloco não encontrado.');
        return;
      }

      const existentes = await this.croquisService.listarPorBloco(this.blocoId);
      this.existentes.set(existentes.length);
      if (croquiParam === 'novo') {
        if (existentes.length >= MAX_CROQUIS_POR_BLOCO) {
          this.erro.set(`Este bloco já tem ${MAX_CROQUIS_POR_BLOCO} croquis, o limite por bloco.`);
          return;
        }
        this.nomeInicial.set(`Croqui ${existentes.length + 1}`);
      } else {
        const croqui = await this.croquisService.obter(croquiParam);
        if (!croqui || croqui.blocoId !== this.blocoId) {
          this.erro.set('Croqui não encontrado.');
          return;
        }
        this.croquiId = croqui.id!;
        const dados = (await this.croquisService.carregarDados(croqui)) as SavedCroqui;
        this.inicial.set({ ...dados, name: croqui.nome || dados.name });
      }
    } catch (e) {
      console.error('Erro ao abrir croqui:', e);
      this.erro.set('Não foi possível carregar o croqui.');
    } finally {
      this.carregando.set(false);
    }
  }

  /** Usado pelo guarda de rota ao sair por outro caminho (botão voltar do navegador). */
  podeSair(): boolean {
    const editor = this.editor();
    if (editor?.criandoCroquis()) {
      return confirm('Os croquis do arquivo ainda estão sendo criados. Se sair agora, só os que já ficaram prontos serão salvos. Sair mesmo assim?');
    }
    if (!editor || !editor.hasUnsavedChanges()) return true;
    return confirm('O croqui tem alterações não salvas. Sair mesmo assim?');
  }

  /** Depois de criar croquis a partir de um KMZ, mostra a lista do bloco. */
  aposImportar(): void {
    this.voltarParaLista();
  }

  voltarParaLista(): void {
    this.router.navigate(['/croquis', this.blocoId]);
  }
}
