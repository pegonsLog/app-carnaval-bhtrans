import { Injectable } from '@angular/core';
import * as XLSX from 'xlsx';

/** Uma linha do arquivo relacaoColunaAtributo.csv. */
export interface RelacaoColuna {
  /** Nome da coluna na planilha da Belotur (ex.: "Nome Do Bloco"). */
  coluna: string;
  /** Atributo da interface Blocos (ex.: "nomeDoBloco"). */
  atributo: string;
}

export interface ResultadoCabecalho {
  /** Cabeçalho depois da troca, na ordem das colunas da planilha. */
  colunas: string[];
  /** Colunas trocadas: nome na planilha -> atributo. */
  renomeadas: RelacaoColuna[];
  /** Colunas da planilha que não estão no arquivo de relação (ficam como estão). */
  naoReconhecidas: string[];
}

/** Arquivo da raiz do projeto, publicado em assets/ (ver angular.json). */
const ARQUIVO_RELACAO = 'assets/relacaoColunaAtributo.csv';

/**
 * Troca os nomes das colunas da planilha da Belotur pelos nomes dos atributos
 * da interface Blocos, usando o arquivo relacaoColunaAtributo.csv
 * (uma linha por coluna: "Nome na planilha;atributo").
 */
@Injectable({ providedIn: 'root' })
export class ColunasPlanilhaService {
  private relacao?: Promise<RelacaoColuna[]>;

  /** Relação coluna -> atributo, lida uma vez e guardada. */
  carregarRelacao(): Promise<RelacaoColuna[]> {
    this.relacao ??= this.lerArquivo().catch((e) => {
      this.relacao = undefined; // tenta de novo na próxima importação
      throw e;
    });
    return this.relacao;
  }

  /**
   * Renomeia a linha de cabeçalho (primeira linha) da planilha no lugar.
   * A comparação ignora maiúsculas, acentos, espaços repetidos e "?" no fim,
   * e uma coluna que já tem o nome do atributo continua valendo.
   */
  async renomearCabecalho(planilha: XLSX.WorkSheet): Promise<ResultadoCabecalho> {
    const relacao = await this.carregarRelacao();
    const porNome = new Map<string, string>();
    for (const { coluna, atributo } of relacao) {
      porNome.set(this.normalizar(coluna), atributo);
      porNome.set(this.normalizar(atributo), atributo);
    }

    const resultado: ResultadoCabecalho = { colunas: [], renomeadas: [], naoReconhecidas: [] };
    if (!planilha['!ref']) return resultado;
    const area = XLSX.utils.decode_range(planilha['!ref']);
    const linha = area.s.r;

    for (let c = area.s.c; c <= area.e.c; c++) {
      const endereco = XLSX.utils.encode_cell({ r: linha, c });
      const celula = planilha[endereco];
      const original = String(celula?.v ?? '').trim();
      if (!original) continue;

      const atributo = porNome.get(this.normalizar(original));
      if (!atributo) {
        resultado.naoReconhecidas.push(original);
        resultado.colunas.push(original);
        continue;
      }
      if (atributo !== original) {
        planilha[endereco] = { t: 's', v: atributo, w: atributo };
        resultado.renomeadas.push({ coluna: original, atributo });
      }
      resultado.colunas.push(atributo);
    }
    return resultado;
  }

  private async lerArquivo(): Promise<RelacaoColuna[]> {
    const resposta = await fetch(ARQUIVO_RELACAO, { cache: 'no-cache' });
    if (!resposta.ok) {
      throw new Error(`Não foi possível ler o arquivo de relação de colunas (${resposta.status}).`);
    }
    const texto = this.decodificar(await resposta.arrayBuffer());
    const relacao: RelacaoColuna[] = [];
    for (const linha of texto.split(/\r?\n/)) {
      const [coluna, atributo] = linha.split(';').map((p) => p?.trim() ?? '');
      if (coluna && atributo) relacao.push({ coluna, atributo });
    }
    if (relacao.length === 0) throw new Error('O arquivo de relação de colunas está vazio.');
    return relacao;
  }

  /** O arquivo pode estar em UTF-8 ou em Latin-1 (padrão do Excel no Windows). */
  private decodificar(bytes: ArrayBuffer): string {
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^\uFEFF/, '');
    } catch {
      return new TextDecoder('windows-1252').decode(bytes);
    }
  }

  private normalizar(texto: string): string {
    return texto
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[º°]/g, 'o')
      .replace(/\?+$/, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }
}
