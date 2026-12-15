import type { ExpenseCategory, UserProfile, WorkArea } from '../types/app';
import { EXPENSE_CATEGORIES } from './format';

export const WORK_AREAS = {
  road: {
    label: 'Entregas e Rua',
    detail: 'Corridas, fretes e entregas.',
    incomeExample: 'Ex.: Corrida, entrega ou frete',
    expenseExample: 'Ex.: Combustível, almoço ou manutenção',
    categories: ['Gasto de trabalho', 'Combustível', 'Alimentação', 'Manutenção Moto/Carro'],
  },
  services: {
    label: 'Autônomo e Serviços',
    detail: 'Atendimentos, serviços e projetos.',
    incomeExample: 'Ex.: Atendimento, diária ou projeto',
    expenseExample: 'Ex.: Material, ferramenta ou taxa da plataforma',
    categories: ['Gasto de trabalho', 'Estoque e insumos', 'Ferramentas e serviços', 'Taxas e comissões'],
  },
  business: {
    label: 'Comércio e Empresa',
    detail: 'Vendas, fornecedores e operação do negócio.',
    incomeExample: 'Ex.: Venda no Pix ou pedido do dia',
    expenseExample: 'Ex.: Estoque, embalagem ou taxa do cartão',
    categories: ['Estoque e insumos', 'Taxas e comissões', 'Ferramentas e serviços', 'Gasto de trabalho'],
  },
} satisfies Record<WorkArea, { label: string; detail: string; incomeExample: string; expenseExample: string; categories: ExpenseCategory[] }>;

export function usesVehicleTools(profile: Pick<UserProfile, 'workArea' | 'vehicleToolsEnabled'>): boolean {
  if ((profile.workArea ?? 'road') === 'road') return true;
  return profile.vehicleToolsEnabled ?? false;
}

export function expenseCategoriesForArea(area: WorkArea): ExpenseCategory[] {
  const preferred: ExpenseCategory[] = WORK_AREAS[area].categories;
  return [...preferred, ...EXPENSE_CATEGORIES.filter((category) => !preferred.includes(category))];
}
