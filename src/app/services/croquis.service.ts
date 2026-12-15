import { Injectable, inject } from '@angular/core';
import {
  Firestore,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from '@angular/fire/firestore';
import {
  Storage,
  deleteObject,
  getBytes,
  getDownloadURL,
  ref,
  uploadBytes,
} from '@angular/fire/storage';
import { Croqui, MAX_CROQUIS_POR_BLOCO } from '../interfaces/croqui.interface';
import { AuthService } from './auth.service';

/** Dados para gravar um croqui (novo ou existente). */
export interface CroquiParaSalvar {
  /** Ausente = croqui novo. */
  id?: string;
  blocoId: string;
  nome: string;
  /** Identificação estável do bloco (ver interface Croqui). Se ausente, é lida do bloco. */
  numeroInscricao?: string;
  dataDesfile?: string;
  /** Só para croqui novo: entra no documento do bloco (padrão: sim). */
  noDocumento?: boolean;
  /** Conteúdo do croqui no formato do Croquis BH (serializado em JSON). */
  dados: unknown;
  imagem: Blob;
  larguraImagem: number;
  alturaImagem: number;
}

/** Imagem de um croqui pronta para PDF/DOCX. */
export interface ImagemCroqui {
  croqui: Croqui;
  bytes: Uint8Array;
  dataUrl: string;
}

/**
 * Croquis dos blocos: metadados no Firestore (coleção `croquis`, ligada ao bloco
 * por `blocoId`) e arquivos no Storage (`croquis/{blocoId}/{croquiId}.json|.jpg`).
 */
@Injectable({ providedIn: 'root' })
export class CroquisService {
  private firestore = inject(Firestore);
  private storage = inject(Storage);
  private authService = inject(AuthService);

  private readonly colecao = 'croquis';

  /** Croquis do bloco, do mais antigo para o mais novo. */
  async listarPorBloco(blocoId: string): Promise<Croqui[]> {
    const q = query(collection(this.firestore, this.colecao), where('blocoId', '==', blocoId));
    const snapshot = await getDocs(q);
    const croquis = snapshot.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Croqui, 'id'>) }));
    return croquis.sort((a, b) => this.tempo(a.criadoEm) - this.tempo(b.criadoEm));
  }

  /** IDs dos blocos que têm pelo menos um croqui. */
  async blocosComCroqui(): Promise<Set<string>> {
    const snapshot = await getDocs(collection(this.firestore, this.colecao));
    return new Set(snapshot.docs.map((d) => (d.data() as Croqui).blocoId).filter(Boolean));
  }

  /** Documento do bloco (coleção `blocos`). */
  async obterBloco(blocoId: string): Promise<any | null> {
    const snapshot = await getDoc(doc(this.firestore, 'blocos', blocoId));
    return snapshot.exists() ? { id: snapshot.id, ...snapshot.data() } : null;
  }

  /** URL da imagem com a data da última alteração, para o navegador não mostrar a versão antiga. */
  urlImagem(croqui: Croqui): string {
    const versao = this.tempo(croqui.atualizadoEm);
    if (!croqui.imagemUrl || versao === Number.MAX_SAFE_INTEGER) return croqui.imagemUrl;
    return `${croqui.imagemUrl}${croqui.imagemUrl.includes('?') ? '&' : '?'}v=${versao}`;
  }

  async obter(id: string): Promise<Croqui | null> {
    const snapshot = await getDoc(doc(this.firestore, this.colecao, id));
    return snapshot.exists() ? { id: snapshot.id, ...(snapshot.data() as Omit<Croqui, 'id'>) } : null;
  }

  /** Conteúdo do croqui (formato do Croquis BH). */
  async carregarDados(croqui: Croqui): Promise<unknown> {
    const bytes = await getBytes(ref(this.storage, croqui.dadosPath));
    return JSON.parse(new TextDecoder('utf-8').decode(bytes));
  }

  /** Grava o croqui (arquivos no Storage e metadados no Firestore) e devolve o ID. */
  async salvar(dados: CroquiParaSalvar): Promise<string> {
    const novo = !dados.id;
    if (novo) {
      const existentes = await this.listarPorBloco(dados.blocoId);
      if (existentes.length >= MAX_CROQUIS_POR_BLOCO) {
        throw new Error(`O bloco já tem ${MAX_CROQUIS_POR_BLOCO} croquis (limite).`);
      }
    }
    const docRef = novo ? doc(collection(this.firestore, this.colecao)) : doc(this.firestore, this.colecao, dados.id!);
    const base = `croquis/${dados.blocoId}/${docRef.id}`;
    const dadosPath = `${base}.json`;
    const imagemPath = `${base}.jpg`;

    const json = new Blob([JSON.stringify(dados.dados)], { type: 'application/json' });
    await uploadBytes(ref(this.storage, dadosPath), json, { contentType: 'application/json' });
    const imagemRef = ref(this.storage, imagemPath);
    await uploadBytes(imagemRef, dados.imagem, { contentType: 'image/jpeg' });
    const imagemUrl = await getDownloadURL(imagemRef);

    // Guarda a inscrição e a data do bloco para religar o croqui se o bloco for recriado
    let { numeroInscricao, dataDesfile } = dados;
    if (numeroInscricao === undefined) {
      const bloco = await this.obterBloco(dados.blocoId);
      numeroInscricao = String(bloco?.numeroInscricao ?? '').trim();
      dataDesfile = this.dataIso(bloco?.dataDoDesfile);
    }

    const usuario = this.authService.usuarioLogado?.matricula || '';
    const campos = {
      blocoId: dados.blocoId,
      numeroInscricao: numeroInscricao || '',
      dataDesfile: dataDesfile || '',
      nome: dados.nome,
      dadosPath,
      imagemPath,
      imagemUrl,
      larguraImagem: dados.larguraImagem,
      alturaImagem: dados.alturaImagem,
      atualizadoEm: serverTimestamp(),
      atualizadoPor: usuario,
    };
    if (novo) {
      await setDoc(docRef, {
        ...campos,
        noDocumento: dados.noDocumento ?? true,
        criadoEm: serverTimestamp(),
        criadoPor: usuario,
      });
    } else {
      await updateDoc(docRef, campos);
    }
    return docRef.id;
  }

  /**
   * Cria um croqui novo no mesmo bloco, com o mesmo conteúdo e a mesma imagem
   * do original, e devolve o ID da cópia.
   */
  async duplicar(croqui: Croqui, nome: string): Promise<string> {
    const [dados, imagem] = await Promise.all([
      this.carregarDados(croqui),
      getBytes(ref(this.storage, croqui.imagemPath)),
    ]);
    return this.salvar({
      blocoId: croqui.blocoId,
      numeroInscricao: croqui.numeroInscricao,
      dataDesfile: croqui.dataDesfile,
      noDocumento: croqui.noDocumento !== false,
      nome,
      dados: dados && typeof dados === 'object' ? { ...(dados as object), name: nome } : dados,
      imagem: new Blob([imagem], { type: 'image/jpeg' }),
      larguraImagem: croqui.larguraImagem,
      alturaImagem: croqui.alturaImagem,
    });
  }

  /**
   * Mantém os croquis ligados aos blocos depois de uma importação da planilha.
   *
   * - Croqui cujo bloco ainda existe: grava a inscrição e a data do bloco no
   *   croqui, se faltarem (croquis criados antes desta versão).
   * - Croqui cujo bloco foi apagado (por exemplo, "Excluir Todos os Blocos" e
   *   nova importação): procura o bloco novo com a mesma inscrição e, se houver
   *   mais de um, com a mesma data do desfile, e troca o `blocoId`.
   *
   * Os croquis nunca são apagados aqui; os que não encontram bloco ficam
   * guardados e são religados numa próxima importação.
   */
  async revincularCroquis(blocos: any[]): Promise<{ revinculados: number; semBloco: number }> {
    const snapshot = await getDocs(collection(this.firestore, this.colecao));
    if (snapshot.empty) return { revinculados: 0, semBloco: 0 };

    const porId = new Map<string, any>(blocos.map((b) => [b.id, b]));
    const porInscricao = new Map<string, any[]>();
    for (const b of blocos) {
      const inscricao = String(b.numeroInscricao ?? '').trim();
      if (!inscricao) continue;
      porInscricao.set(inscricao, [...(porInscricao.get(inscricao) ?? []), b]);
    }

    let revinculados = 0;
    let semBloco = 0;
    for (const d of snapshot.docs) {
      const croqui = d.data() as Croqui;
      const atual = porId.get(croqui.blocoId);

      if (atual) {
        const inscricao = String(atual.numeroInscricao ?? '').trim();
        const data = this.dataIso(atual.dataDoDesfile);
        if (croqui.numeroInscricao !== inscricao || croqui.dataDesfile !== data) {
          await updateDoc(d.ref, { numeroInscricao: inscricao, dataDesfile: data });
        }
        continue;
      }

      const candidatos = porInscricao.get(String(croqui.numeroInscricao ?? '').trim()) ?? [];
      const novo =
        candidatos.length === 1
          ? candidatos[0]
          : candidatos.find((b) => this.dataIso(b.dataDoDesfile) === croqui.dataDesfile);
      if (novo) {
        await updateDoc(d.ref, {
          blocoId: novo.id,
          dataDesfile: this.dataIso(novo.dataDoDesfile),
        });
        revinculados++;
      } else {
        semBloco++;
      }
    }
    return { revinculados, semBloco };
  }

  /** Data no formato AAAA-MM-DD (aceita Timestamp do Firestore, Date ou texto). */
  private dataIso(valor: any): string {
    if (!valor) return '';
    const data = typeof valor.toDate === 'function' ? valor.toDate() : new Date(valor);
    if (isNaN(data.getTime())) return '';
    const mes = String(data.getMonth() + 1).padStart(2, '0');
    const dia = String(data.getDate()).padStart(2, '0');
    return `${data.getFullYear()}-${mes}-${dia}`;
  }

  /** Marca se o croqui entra ou não no documento do bloco. */
  async definirNoDocumento(id: string, noDocumento: boolean): Promise<void> {
    await updateDoc(doc(this.firestore, this.colecao, id), { noDocumento });
  }

  /** Remove os arquivos e o documento do croqui. */
  async excluir(croqui: Croqui): Promise<void> {
    for (const path of [croqui.dadosPath, croqui.imagemPath]) {
      try {
        await deleteObject(ref(this.storage, path));
      } catch (e: any) {
        if (e?.code !== 'storage/object-not-found') throw e;
      }
    }
    await deleteDoc(doc(this.firestore, this.colecao, croqui.id!));
  }

  /**
   * Imagens dos croquis do bloco que entram no documento, para PDF e DOCX
   * (ignora as que não carregarem).
   */
  async carregarImagens(blocoId: string): Promise<ImagemCroqui[]> {
    let croquis: Croqui[] = [];
    try {
      croquis = (await this.listarPorBloco(blocoId)).filter((c) => c.noDocumento !== false);
    } catch (e) {
      console.error('Erro ao listar croquis:', e);
      return [];
    }
    const imagens: ImagemCroqui[] = [];
    for (const croqui of croquis) {
      try {
        const bytes = new Uint8Array(await getBytes(ref(this.storage, croqui.imagemPath)));
        imagens.push({ croqui, bytes, dataUrl: `data:image/jpeg;base64,${this.base64(bytes)}` });
      } catch (e) {
        console.error(`Erro ao carregar imagem do croqui ${croqui.nome}:`, e);
      }
    }
    return imagens;
  }

  private base64(bytes: Uint8Array): string {
    let binario = '';
    const passo = 0x8000;
    for (let i = 0; i < bytes.length; i += passo) {
      binario += String.fromCharCode(...bytes.subarray(i, i + passo));
    }
    return btoa(binario);
  }

  private tempo(valor: any): number {
    if (!valor) return Number.MAX_SAFE_INTEGER;
    if (typeof valor.toMillis === 'function') return valor.toMillis();
    const data = new Date(valor);
    return isNaN(data.getTime()) ? Number.MAX_SAFE_INTEGER : data.getTime();
  }
}
