import { Injectable, inject } from '@angular/core';
import {
  Firestore,
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  serverTimestamp,
  writeBatch,
} from '@angular/fire/firestore';
import { AuthService } from './auth.service';
import {
  MAX_NOME_ITEM,
  chaveNome,
  itemGravado,
  itensUnicos,
  limparProps,
  type ArmazenamentoBiblioteca,
  type ItemBiblioteca,
  type NovoItemBiblioteca,
} from '../croquis/editor/biblioteca';

/**
 * Biblioteca de objetos dos croquis, a mesma para todos os blocos. Cada item é um documento
 * da coleção `bibliotecaCroqui` (as imagens dos ícones vão no próprio documento, em data URL).
 */
@Injectable({ providedIn: 'root' })
export class BibliotecaCroquiService implements ArmazenamentoBiblioteca {
  private firestore = inject(Firestore);
  private authService = inject(AuthService);

  private readonly colecao = 'bibliotecaCroqui';
  /** Escritas por lote (o Firestore aceita até 500). */
  private static readonly LOTE = 400;
  /** A biblioteca fica em memória entre um croqui e outro, por até 5 minutos. */
  private static readonly CACHE_MS = 5 * 60 * 1000;
  private cache?: { quando: number; dados: Promise<ItemBiblioteca[]> };

  async listar(): Promise<ItemBiblioteca[]> {
    if (!this.cache || Date.now() - this.cache.quando > BibliotecaCroquiService.CACHE_MS) {
      const dados = this.ler();
      const cache = { quando: Date.now(), dados };
      this.cache = cache;
      dados.catch(() => {
        if (this.cache === cache) this.cache = undefined;
      });
    }
    return [...(await this.cache.dados)];
  }

  async adicionar(item: NovoItemBiblioteca): Promise<ItemBiblioteca> {
    const dados = this.paraGravar(item, true);
    const ref = await addDoc(collection(this.firestore, this.colecao), dados);
    this.cache = undefined;
    return { id: ref.id, nome: dados.nome, kind: dados.kind, props: dados.props };
  }

  async excluir(id: string): Promise<void> {
    await deleteDoc(doc(this.firestore, this.colecao, id));
    this.cache = undefined;
  }

  async incorporar(itens: NovoItemBiblioteca[]): Promise<{ novos: number; atualizados: number }> {
    this.cache = undefined;
    // Lê do servidor na hora: outra pessoa pode ter mexido na biblioteca
    const existentes = new Map((await this.ler()).map((i) => [chaveNome(i.nome), i.id]));
    const unicos = itensUnicos(itens);
    let novos = 0;
    let atualizados = 0;
    for (let inicio = 0; inicio < unicos.length; inicio += BibliotecaCroquiService.LOTE) {
      const lote = writeBatch(this.firestore);
      for (const item of unicos.slice(inicio, inicio + BibliotecaCroquiService.LOTE)) {
        const id = existentes.get(chaveNome(item.nome));
        if (id) {
          lote.update(doc(this.firestore, this.colecao, id), this.paraGravar(item, false));
          atualizados++;
        } else {
          lote.set(doc(collection(this.firestore, this.colecao)), this.paraGravar(item, true));
          novos++;
        }
      }
      await lote.commit();
    }
    this.cache = undefined;
    return { novos, atualizados };
  }

  private async ler(): Promise<ItemBiblioteca[]> {
    const snapshot = await getDocs(collection(this.firestore, this.colecao));
    return snapshot.docs
      .map((d) => itemGravado(d.id, d.data()))
      .filter((item): item is ItemBiblioteca => !!item);
  }

  private paraGravar(item: NovoItemBiblioteca, novo: boolean) {
    const usuario = this.authService.usuarioLogado?.matricula || '';
    return {
      nome: item.nome.trim().slice(0, MAX_NOME_ITEM),
      kind: item.kind,
      props: limparProps(item.props),
      atualizadoEm: serverTimestamp(),
      atualizadoPor: usuario,
      ...(novo ? { criadoEm: serverTimestamp(), criadoPor: usuario } : {}),
    };
  }
}
