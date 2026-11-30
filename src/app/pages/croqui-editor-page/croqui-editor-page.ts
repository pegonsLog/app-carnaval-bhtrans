import { Component, OnInit, inject, signal, viewChild } from '@angular/core';
import { Location } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { CroquiEditorComponent, type CroquiSalvo } from '../../croquis/editor/croqui-editor';
import type { SavedCroqui } from '../../croquis/editor/croqui.store';
import { CroquisService } from '../../services/croquis.service';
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

  private readonly editor = viewChild(CroquiEditorComponent);

  readonly carregando = signal(true);
  readonly erro = signal('');
  readonly blocoNome = signal('');
  readonly blocoData = signal('');
  readonly inicial = signal<SavedCroqui | null>(null);
  readonly nomeInicial = signal('Croqui 1');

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
      // Troca "novo" pelo ID na barra de endereço sem recarregar o editor
      this.location.replaceState(`/croquis/${this.blocoId}/${id}`);
    }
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
      this.blocoNome.set(bloco.nomeDoBloco || '');
      this.blocoData.set(this.formatarData(bloco.dataDoDesfile));

      if (croquiParam === 'novo') {
        const existentes = await this.croquisService.listarPorBloco(this.blocoId);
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
    if (!editor || !editor.hasUnsavedChanges()) return true;
    return confirm('O croqui tem alterações não salvas. Sair mesmo assim?');
  }

  voltarParaLista(): void {
    this.router.navigate(['/croquis', this.blocoId]);
  }

  private formatarData(valor: any): string {
    if (!valor) return '';
    try {
      const data = valor.toDate ? valor.toDate() : new Date(valor);
      if (!isNaN(data.getTime())) return data.toLocaleDateString('pt-BR');
    } catch {
      return String(valor);
    }
    return '';
  }
}
