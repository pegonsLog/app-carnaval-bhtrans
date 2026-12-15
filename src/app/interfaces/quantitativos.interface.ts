/**
 * Quantitativos operacionais lançados no documento do bloco.
 * Ficam no próprio documento do bloco (coleção `blocos`), cada tipo num campo:
 * `fechamentos`, `reservasArea`, `agentes` e `faixasTecido`.
 */
export interface Quantitativo {
    local: string;
    quantidade: number;
    /** Descrição do item (no caso dos agentes, a função). */
    descricao: string;
}

/** Tipo de quantitativo: define o título, o campo no bloco e o nome da descrição. */
export interface TipoQuantitativo {
    /** Campo do bloco onde a lista é gravada. */
    campo: 'fechamentos' | 'reservasArea' | 'agentes' | 'faixasTecido';
    /** Título no plural (modal, documento, PDF e DOCX). */
    titulo: string;
    /** Nome de um item, para "Adicionar ..." e "Nenhum ... cadastrado". */
    item: string;
    /** Rótulo do campo descrição ("Descrição" ou "Função"). */
    rotuloDescricao: string;
    /** Texto de exemplo do campo local. */
    exemploLocal: string;
    /** Texto de exemplo do campo descrição. */
    exemploDescricao: string;
    /** "o"/"a": concordância de "Nenhum/Nenhuma ... cadastrado/cadastrada". */
    genero: 'o' | 'a';
}

export const TIPOS_QUANTITATIVO: Record<TipoQuantitativo['campo'], TipoQuantitativo> = {
    fechamentos: {
        campo: 'fechamentos',
        titulo: 'Fechamentos',
        item: 'fechamento',
        rotuloDescricao: 'Descrição',
        exemploLocal: 'Ex.: Av. Afonso Pena x Rua da Bahia',
        exemploDescricao: 'Ex.: Fechamento total com cavaletes',
        genero: 'o',
    },
    reservasArea: {
        campo: 'reservasArea',
        titulo: 'Reservas de Área',
        item: 'reserva de área',
        rotuloDescricao: 'Descrição',
        exemploLocal: 'Ex.: Rua Tupis, entre Av. Amazonas e Rua Rio de Janeiro',
        exemploDescricao: 'Ex.: Proibido estacionar, lado par',
        genero: 'a',
    },
    agentes: {
        campo: 'agentes',
        titulo: 'Agentes',
        item: 'agente',
        rotuloDescricao: 'Função',
        exemploLocal: 'Ex.: Praça da Estação',
        exemploDescricao: 'Ex.: Controle de tráfego',
        genero: 'o',
    },
    faixasTecido: {
        campo: 'faixasTecido',
        titulo: 'Faixas de Pano',
        item: 'faixa de pano',
        rotuloDescricao: 'Descrição',
        exemploLocal: 'Ex.: Av. do Contorno, altura do nº 1000',
        exemploDescricao: 'Ex.: Aviso de interdição para o dia 24/01',
        genero: 'a',
    },
};

/** Ordem em que os quantitativos aparecem no documento. */
export const ORDEM_QUANTITATIVOS: TipoQuantitativo['campo'][] = [
    'fechamentos',
    'reservasArea',
    'agentes',
    'faixasTecido',
];

/**
 * Lê a lista gravada no bloco. Aceita o formato antigo dos agentes
 * (campo `funcao`/`atividade`) e descarta itens sem local.
 */
export function lerQuantitativos(bloco: any, campo: TipoQuantitativo['campo']): Quantitativo[] {
    const lista = Array.isArray(bloco?.[campo]) ? bloco[campo] : [];
    return lista
        .map((item: any) => ({
            local: String(item?.local ?? item?.endereco ?? '').trim(),
            quantidade: Math.max(0, Math.round(Number(item?.quantidade) || 0)),
            descricao: String(item?.descricao ?? item?.funcao ?? item?.atividade ?? item?.sinalizacao ?? '').trim(),
        }))
        .filter((item: Quantitativo) => item.local);
}

/** Soma das quantidades de uma lista. */
export function totalQuantitativos(itens: Quantitativo[]): number {
    return itens.reduce((total, item) => total + (item.quantidade || 0), 0);
}
