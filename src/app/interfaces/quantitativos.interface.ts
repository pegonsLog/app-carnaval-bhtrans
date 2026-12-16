/**
 * Quantitativos operacionais lançados no documento do bloco.
 * Ficam no próprio documento do bloco (coleção `blocos`), cada tipo num campo:
 * `fechamentos`, `reservasArea`, `agentes` e `faixasTecido`.
 *
 * Faixas de pano: local, quantidade e descrição.
 * Fechamentos e reservas de área: local e uma lista de itens com quantidade
 * (ex.: "01 Cavalete", "01 Trânsito Local"), sem descrição.
 * Agentes: local, uma lista de agentes com quantidade (ex.: "01 BHTRANS",
 * "01 Guarda Municipal") e a atividade.
 */
export interface Quantitativo {
    local: string;
    quantidade: number;
    /** Descrição do item (no caso dos agentes, a função). */
    descricao: string;
}

/** Um item de uma reserva de área: quantidade e o que é (cavalete, balizador...). */
export interface ItemReserva {
    quantidade: number;
    item: string;
}

/** Reserva de área: um local com um ou mais itens. */
export interface ReservaArea {
    local: string;
    itens: ItemReserva[];
}

/** Agentes num local: quem está lá (com quantidade) e a atividade. */
export interface Agente extends ReservaArea {
    atividade: string;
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
        // Fechamentos não têm descrição: cada local tem itens com quantidade
        rotuloDescricao: 'Item',
        exemploLocal: 'Ex.: Rua Mannesmann com Rua José Eduardo Moreira',
        exemploDescricao: 'Ex.: Cavalete',
        genero: 'o',
    },
    reservasArea: {
        campo: 'reservasArea',
        titulo: 'Reservas de Área',
        item: 'reserva de área',
        // Reservas não têm descrição: cada local tem itens com quantidade
        rotuloDescricao: 'Item',
        exemploLocal: 'Ex.: Rua Mannesmann com Rua José Eduardo Moreira',
        exemploDescricao: 'Ex.: Cavalete',
        genero: 'a',
    },
    agentes: {
        campo: 'agentes',
        titulo: 'Agentes',
        item: 'agente',
        rotuloDescricao: 'Atividade',
        exemploLocal: 'Ex.: Rua José Eduardo Moreira c/ Rua Ponta Grossa',
        exemploDescricao: 'Ex.: Garantir fluidez',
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

/**
 * Lê as reservas de área gravadas no bloco. Aceita o formato anterior
 * (local, quantidade e descrição numa linha só): a descrição vira o item.
 */
export function lerReservasArea(bloco: any): ReservaArea[] {
    return lerLocaisComItens(bloco, 'reservasArea').map(({ local, itens }) => ({ local, itens }));
}

/** Lê os fechamentos gravados no bloco (mesmo formato das reservas de área). */
export function lerFechamentos(bloco: any): ReservaArea[] {
    return lerLocaisComItens(bloco, 'fechamentos').map(({ local, itens }) => ({ local, itens }));
}

/**
 * Lê os agentes gravados no bloco. Aceita o formato anterior (local, quantidade
 * e descrição/função numa linha só): a descrição vira a atividade.
 */
export function lerAgentes(bloco: any): Agente[] {
    return lerLocaisComItens(bloco, 'agentes');
}

/** Leitura comum de reservas de área e agentes (local + itens com quantidade). */
function lerLocaisComItens(bloco: any, campo: 'fechamentos' | 'reservasArea' | 'agentes'): Agente[] {
    const lista = Array.isArray(bloco?.[campo]) ? bloco[campo] : [];
    // No formato antigo, a descrição de fechamentos e reservas vira o item; a dos agentes, a atividade
    const formatoAntigoComoItem = campo !== 'agentes';
    return lista
        .map((reserva: any) => {
            const antigo = !Array.isArray(reserva?.itens);
            const textoAntigo = reserva?.descricao ?? reserva?.funcao ?? reserva?.sinalizacao ?? '';
            const itens: ItemReserva[] = antigo
                ? [{ quantidade: reserva?.quantidade, item: formatoAntigoComoItem ? textoAntigo : (reserva?.orgao ?? '') }]
                : reserva.itens;
            return {
                local: String(reserva?.local ?? reserva?.endereco ?? '').trim(),
                atividade: String(reserva?.atividade ?? (antigo && !formatoAntigoComoItem ? textoAntigo : '')).trim(),
                itens: itens
                    .map((i: any) => ({
                        quantidade: Math.max(0, Math.round(Number(i?.quantidade) || 0)),
                        item: String(i?.item ?? '').trim(),
                    }))
                    .filter((i: ItemReserva) => i.quantidade > 0 || i.item),
            };
        })
        .filter((reserva: Agente) => reserva.local);
}

/** "01 Cavalete": quantidade com dois dígitos e o item. */
export function formatarItemReserva(item: ItemReserva): string {
    return `${String(item.quantidade).padStart(2, '0')} ${item.item}`.trim();
}

/** Coluna de uma tabela de quantitativos no documento. */
export interface ColunaQuantitativo {
    titulo: string;
    /** Parte da largura útil da página (as frações somam 1). */
    largura: number;
    centro?: boolean;
}

/**
 * Tabela pronta para o documento, o PDF e o DOCX. Cada célula é um texto;
 * quebras de linha (\n) separam as linhas dentro da célula.
 */
export interface TabelaQuantitativo {
    titulo: string;
    colunas: ColunaQuantitativo[];
    linhas: string[][];
    /** Linha de total (só nas faixas de pano: nos outros os itens são de tipos diferentes). */
    rodape: string[] | null;
}

/** Tabelas de quantitativos do bloco, só dos tipos com lançamentos, na ordem do documento. */
export function montarTabelasQuantitativos(bloco: any): TabelaQuantitativo[] {
    const tabelas: TabelaQuantitativo[] = [];
    for (const campo of ORDEM_QUANTITATIVOS) {
        const tipo = TIPOS_QUANTITATIVO[campo];
        if (campo === 'reservasArea' || campo === 'fechamentos') {
            const reservas = campo === 'fechamentos' ? lerFechamentos(bloco) : lerReservasArea(bloco);
            if (!reservas.length) continue;
            tabelas.push({
                titulo: tipo.titulo,
                colunas: [
                    { titulo: 'Local', largura: 0.6 },
                    { titulo: 'Quantidade', largura: 0.4 },
                ],
                linhas: reservas.map((r) => [r.local, r.itens.map(formatarItemReserva).join('\n') || '-']),
                rodape: null,
            });
            continue;
        }
        if (campo === 'agentes') {
            const agentes = lerAgentes(bloco);
            if (!agentes.length) continue;
            tabelas.push({
                titulo: tipo.titulo,
                colunas: [
                    { titulo: 'Local', largura: 0.38 },
                    { titulo: 'Agente', largura: 0.3 },
                    { titulo: 'Atividade', largura: 0.32 },
                ],
                linhas: agentes.map((a) => [
                    a.local,
                    a.itens.map(formatarItemReserva).join('\n') || '-',
                    a.atividade || '-',
                ]),
                rodape: null,
            });
            continue;
        }
        const itens = lerQuantitativos(bloco, campo);
        if (!itens.length) continue;
        tabelas.push({
            titulo: tipo.titulo,
            colunas: [
                { titulo: '#', largura: 0.05, centro: true },
                { titulo: 'Local', largura: 0.43 },
                { titulo: 'Qtd.', largura: 0.09, centro: true },
                { titulo: tipo.rotuloDescricao, largura: 0.43 },
            ],
            linhas: itens.map((item, i) => [String(i + 1), item.local, String(item.quantidade), item.descricao || '-']),
            rodape: ['', 'Total', String(totalQuantitativos(itens)), ''],
        });
    }
    return tabelas;
}
