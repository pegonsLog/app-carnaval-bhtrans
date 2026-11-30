/** Croqui de um bloco. Documento da coleção `croquis` no Firestore. */
export interface Croqui {
    id?: string;
    /** ID do documento do bloco na coleção `blocos`. */
    blocoId: string;
    nome: string;
    /** Caminho no Storage do arquivo do croqui (.croqui.json, formato do Croquis BH). */
    dadosPath: string;
    /** Caminho no Storage e URL pública da imagem (JPEG) usada no documento do bloco. */
    imagemPath: string;
    imagemUrl: string;
    larguraImagem: number;
    alturaImagem: number;
    criadoEm: any;
    atualizadoEm: any;
    criadoPor?: string;
    atualizadoPor?: string;
}

/** Limite de croquis por bloco. */
export const MAX_CROQUIS_POR_BLOCO = 10;
