/** Croqui de um bloco. Documento da coleção `croquis` no Firestore. */
export interface Croqui {
    id?: string;
    /** ID do documento do bloco na coleção `blocos`. */
    blocoId: string;
    /**
     * Identificação do bloco que não muda entre importações da planilha. Se o
     * documento do bloco for apagado e recriado, o croqui é religado por elas.
     */
    numeroInscricao?: string;
    /** Data do desfile no formato AAAA-MM-DD (separa blocos com a mesma inscrição). */
    dataDesfile?: string;
    nome: string;
    /** Entra no documento do bloco (página, PDF e DOCX). Ausente = entra. */
    noDocumento?: boolean;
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
