import { Capa } from './capa.interface';
import { Croqui } from './croqui.interface';
import { formatarItemReserva, lerFechamentos, lerReservasArea } from './quantitativos.interface';

/**
 * Ordem de Serviço (OS) de sinalização do bloco, no modelo que o RPA do Carnaval 2027 gera
 * ("OS 000_2027 - BLOCO ....docx"). Tudo vem do bloco: dados da planilha Belotur, reservas de
 * área, fechamentos, croquis e o número da OS (campo `numeroOS`, digitado na tela da OS).
 */

/** Horário a partir do qual as reservas de área são implantadas, na véspera do desfile. */
export const HORARIO_IMPLANTACAO_RESERVAS = '20:00';

/** Linha da tabela "Reserva de área / Fechamentos": endereço e sinalização ("08 Balizadores"). */
export interface LinhaSinalizacaoOS {
    local: string;
    itens: string[];
}

/** Quantidade de um item de sinalização no evento (reservas de área + fechamentos). */
export interface TotalSinalizacaoOS {
    item: string;
    quantidade: number;
}

/** Croqui anexado à OS e o título da página dele. */
export interface MapaOS {
    titulo: string;
    croqui: Croqui;
}

/** Ordem alfabética, sem diferenciar acentos e maiúsculas ("Água" fica junto de "Agave"). */
function comparar(a: string, b: string): number {
    return a.localeCompare(b, 'pt-BR', { sensitivity: 'base', numeric: true });
}

/** Texto sem acentos, em minúsculas e com espaços simples. */
function normalizar(texto: string): string {
    return texto
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .trim();
}

/** Reservas de área e fechamentos numa tabela só, em ordem alfabética de endereço (como no RPA). */
export function linhasSinalizacaoOS(bloco: any): LinhaSinalizacaoOS[] {
    return [...lerReservasArea(bloco), ...lerFechamentos(bloco)]
        .map(({ local, itens }) => ({ local, itens: itens.map(formatarItemReserva) }))
        .sort((a, b) => comparar(a.local, b.local));
}

/**
 * Total de cada item nas reservas de área e nos fechamentos, em ordem alfabética. Os itens são
 * digitados à mão: "Placas R6a" e "placas r6a" somam juntos, com a grafia que apareceu primeiro.
 */
export function totaisSinalizacaoOS(bloco: any): TotalSinalizacaoOS[] {
    const totais = new Map<string, TotalSinalizacaoOS>();
    for (const { itens } of [...lerReservasArea(bloco), ...lerFechamentos(bloco)]) {
        for (const { item, quantidade } of itens) {
            // Item sem nome não tem como entrar no total
            if (!item) continue;
            const chave = normalizar(item);
            const total = totais.get(chave);
            if (total) total.quantidade += quantidade;
            else totais.set(chave, { item, quantidade });
        }
    }
    return [...totais.values()].sort((a, b) => comparar(a.item, b.item));
}

const TITULOS_MAPAS = {
    reservas: 'MAPA DAS RESERVAS DE ÁREA',
    fechamentos: 'MAPA DOS FECHAMENTOS',
} as const;

type TipoMapa = keyof typeof TITULOS_MAPAS;

/** Pelo nome do croqui: "ÁREA" e "RESERVAS DE ÁREA" são reservas; "FECHAMENTO(S)", fechamentos. */
function tipoDoMapa(nome: string): TipoMapa | null {
    const texto = normalizar(nome || '');
    if (/\b(reservas?|areas?)\b/.test(texto)) return 'reservas';
    if (/\bfechamentos?\b/.test(texto)) return 'fechamentos';
    return null;
}

/**
 * Croquis anexados à OS: primeiro os de reserva de área, depois os de fechamento, cada grupo na
 * ordem de criação. Os outros (agentes, completo...) ficam de fora. Se um grupo tem mais de um
 * croqui, o nome do croqui entra no título para diferenciar as páginas.
 */
export function mapasOS(croquis: Croqui[]): MapaOS[] {
    const grupos: Record<TipoMapa, Croqui[]> = { reservas: [], fechamentos: [] };
    for (const croqui of croquis) {
        const tipo = tipoDoMapa(croqui.nome);
        if (tipo) grupos[tipo].push(croqui);
    }
    return (Object.keys(TITULOS_MAPAS) as TipoMapa[]).flatMap((tipo) =>
        grupos[tipo].map((croqui) => ({
            titulo:
                grupos[tipo].length > 1
                    ? `${TITULOS_MAPAS[tipo]} - ${(croqui.nome || '').toUpperCase()}`
                    : TITULOS_MAPAS[tipo],
            croqui,
        })),
    );
}

/** Sigla da gerência da capa da regional ("Gerência de Ação Regional Barreiro/Oeste - GARBO" → "GARBO"). */
export function siglaGerencia(capa: Capa | null): string {
    const gerencia = (capa?.gerencia || '').trim();
    const sigla = gerencia.match(/[-–—]\s*([A-Za-zÀ-ÿ]+)$/) || gerencia.match(/^([A-Za-zÀ-ÿ]+)$/);
    return sigla ? sigla[1].toUpperCase() : '';
}

/** Só os dígitos do número da OS, com três casas ("5" → "005"); sem número, texto vazio. */
export function normalizarNumeroOS(numero: unknown): string {
    const digitos = String(numero ?? '').replace(/\D/g, '');
    return digitos ? digitos.padStart(3, '0') : '';
}

/** Número da OS no documento: sem número cadastrado sai "000", como no RPA. */
export function formatarNumeroOS(numero: unknown): string {
    return normalizarNumeroOS(numero) || '000';
}

/** Data do bloco (Timestamp do Firestore, Date ou texto); null se não houver ou for inválida. */
export function lerDataBloco(valor: any): Date | null {
    if (!valor) return null;
    const data = valor.toDate ? valor.toDate() : new Date(valor);
    return isNaN(data.getTime()) ? null : data;
}

/** Véspera do desfile: dia da implantação das reservas de área. */
export function vesperaDoDesfile(data: Date): Date {
    const vespera = new Date(data);
    vespera.setDate(vespera.getDate() - 1);
    return vespera;
}
