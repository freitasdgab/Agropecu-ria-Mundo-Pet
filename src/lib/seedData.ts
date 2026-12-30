import type {
  AppSettings,
  Customer,
  DatabaseSnapshot,
  Expense,
  PaymentMethod,
  Product,
  Sale,
  SaleItem,
  StockMovement,
} from '../types/domain.ts'
import { createId, roundMoney } from './format.ts'

export function createDefaultSettings(): AppSettings {
  return {
    storeName: 'Agropecuária Mundo Pet',
    storePhone: '',
    storeCity: '',
    lowStockAlertEnabled: true,
    staffNames: ['Dono', 'Atendente'],
    ownerAuthEnabled: false,
    updatedAt: new Date().toISOString(),
  }
}

function isoDaysAgo(daysAgo: number, hour = 10, minute = 30): string {
  const date = new Date()
  date.setDate(date.getDate() - daysAgo)
  date.setHours(hour, minute, 0, 0)
  return date.toISOString()
}

function isoDaysAhead(daysAhead: number): string {
  const date = new Date()
  date.setDate(date.getDate() + daysAhead)
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function buildSeedSnapshot(): DatabaseSnapshot {
  const now = new Date().toISOString()

  const products: Product[] = [
    {
      id: createId(),
      sku: 'RAC-001',
      name: 'Ração Golden Fórmula Cães Adultos 15kg',
      category: 'Ração',
      unit: 'saco',
      costPrice: 128,
      salePrice: 169.9,
      stock: 18,
      minStock: 6,
      supplier: 'Distribuidora Pet Sul',
      expiryDate: isoDaysAhead(210),
      notes: 'Sabor frango e arroz',
      active: true,
      createdAt: isoDaysAgo(70),
      updatedAt: now,
    },
    {
      id: createId(),
      sku: 'RAC-002',
      name: 'Ração Premier Gatos Castrados 10,1kg',
      category: 'Ração',
      unit: 'saco',
      costPrice: 162,
      salePrice: 215,
      stock: 4,
      minStock: 5,
      supplier: 'Distribuidora Pet Sul',
      expiryDate: isoDaysAhead(180),
      notes: 'Linha ambientes internos',
      active: true,
      createdAt: isoDaysAgo(70),
      updatedAt: now,
    },
    {
      id: createId(),
      sku: 'RAC-003',
      name: 'Ração Aves Postura Farelo 20kg',
      category: 'Ração',
      unit: 'saco',
      costPrice: 54,
      salePrice: 74,
      stock: 22,
      minStock: 8,
      supplier: 'AgroNutri Campo',
      expiryDate: isoDaysAhead(150),
      active: true,
      createdAt: isoDaysAgo(68),
      updatedAt: now,
    },
    {
      id: createId(),
      sku: 'MED-001',
      name: 'Vermífugo Drontal Plus Cães até 10kg',
      category: 'Medicamento',
      unit: 'caixa',
      costPrice: 36,
      salePrice: 58,
      stock: 3,
      minStock: 6,
      supplier: 'VetBrasil Distribuição',
      expiryDate: isoDaysAhead(320),
      notes: 'Caixa com 4 comprimidos',
      active: true,
      createdAt: isoDaysAgo(65),
      updatedAt: now,
    },
    {
      id: createId(),
      sku: 'MED-002',
      name: 'Antipulgas NexGard 10 a 25kg',
      category: 'Medicamento',
      unit: 'un',
      costPrice: 64,
      salePrice: 92,
      stock: 9,
      minStock: 5,
      supplier: 'VetBrasil Distribuição',
      expiryDate: isoDaysAhead(290),
      active: true,
      createdAt: isoDaysAgo(60),
      updatedAt: now,
    },
    {
      id: createId(),
      sku: 'HIG-001',
      name: 'Shampoo Neutro Mundo Pet 500ml',
      category: 'Higiene',
      unit: 'frasco',
      costPrice: 14.5,
      salePrice: 28.9,
      stock: 15,
      minStock: 5,
      supplier: 'PetClean Ltda',
      expiryDate: isoDaysAhead(400),
      active: true,
      createdAt: isoDaysAgo(60),
      updatedAt: now,
    },
    {
      id: createId(),
      sku: 'HIG-002',
      name: 'Areia Sanitária Sílica 4kg',
      category: 'Higiene',
      unit: 'pacote',
      costPrice: 22,
      salePrice: 39.9,
      stock: 11,
      minStock: 4,
      supplier: 'PetClean Ltda',
      active: true,
      createdAt: isoDaysAgo(58),
      updatedAt: now,
    },
    {
      id: createId(),
      sku: 'ACE-001',
      name: 'Coleira Peitoral Nylon Tam. M',
      category: 'Acessório',
      unit: 'un',
      costPrice: 19,
      salePrice: 44.9,
      stock: 7,
      minStock: 3,
      supplier: 'Casa do Pet Atacado',
      active: true,
      createdAt: isoDaysAgo(55),
      updatedAt: now,
    },
    {
      id: createId(),
      sku: 'AGR-001',
      name: 'Sal Mineral Bovino Corte 25kg',
      category: 'Suplemento',
      unit: 'saco',
      costPrice: 68,
      salePrice: 95,
      stock: 14,
      minStock: 6,
      supplier: 'AgroNutri Campo',
      expiryDate: isoDaysAhead(240),
      active: true,
      createdAt: isoDaysAgo(55),
      updatedAt: now,
    },
    {
      id: createId(),
      sku: 'SEM-001',
      name: 'Semente Braquiária Brizantha 5kg',
      category: 'Sementes',
      unit: 'pacote',
      costPrice: 49,
      salePrice: 78.5,
      stock: 2,
      minStock: 5,
      supplier: 'Sementes Vale Verde',
      expiryDate: isoDaysAhead(120),
      notes: 'Reposição prioritária para período chuvoso',
      active: true,
      createdAt: isoDaysAgo(50),
      updatedAt: now,
    },
  ]

  const customers: Customer[] = [
    {
      id: createId(),
      name: 'Carlos Eduardo Silva',
      phone: '(11) 99812-4410',
      address: 'Sítio Boa Esperança, km 4',
      petInfo: '2 cães (Thor e Mel) + criação de aves',
      notes: 'Compra ração de postura mensalmente',
      createdAt: isoDaysAgo(62),
      updatedAt: now,
    },
    {
      id: createId(),
      name: 'Mariana Oliveira',
      phone: '(11) 99104-7782',
      email: 'mariana.oliveira@exemplo.com',
      address: 'Rua das Flores, 128 - Centro',
      petInfo: 'Gata Luna (castrada, 3 anos)',
      createdAt: isoDaysAgo(54),
      updatedAt: now,
    },
    {
      id: createId(),
      name: 'João Batista Mendes',
      phone: '(11) 98733-1905',
      address: 'Fazenda Santa Luzia',
      petInfo: 'Gado de corte (40 cabeças)',
      notes: 'Prefere pagamento via Pix',
      createdAt: isoDaysAgo(48),
      updatedAt: now,
    },
    {
      id: createId(),
      name: 'Fernanda Costa',
      phone: '(11) 99655-3201',
      address: 'Av. Brasil, 540',
      petInfo: 'Golden Retriever (Max, 2 anos)',
      createdAt: isoDaysAgo(35),
      updatedAt: now,
    },
    {
      id: createId(),
      name: 'Rafael Almeida',
      phone: '(11) 98420-6619',
      address: 'Bairro Novo Horizonte, 87',
      petInfo: 'SRD (Bidu) e 2 gatos',
      createdAt: isoDaysAgo(20),
      updatedAt: now,
    },
  ]

  const makeSale = (
    code: number,
    daysAgo: number,
    hour: number,
    customer: Customer | null,
    paymentMethod: PaymentMethod,
    paid: boolean,
    lines: Array<{ index: number; qty: number }>,
    sellerName: string,
    discount = 0,
    notes?: string
  ): Sale => {
    const items: SaleItem[] = lines.map(({ index, qty }) => {
      const p = products[index]
      return {
        productId: p.id,
        productName: p.name,
        unit: p.unit,
        quantity: qty,
        unitPrice: p.salePrice,
        unitCost: p.costPrice,
        subtotal: roundMoney(p.salePrice * qty),
      }
    })
    const subtotal = roundMoney(items.reduce((acc, item) => acc + item.subtotal, 0))
    const safeDiscount = roundMoney(Math.min(discount, subtotal))
    const total = roundMoney(subtotal - safeDiscount)
    const totalCost = roundMoney(items.reduce((acc, item) => acc + item.unitCost * item.quantity, 0))
    const soldAt = isoDaysAgo(daysAgo, hour, 15)

    return {
      id: createId(),
      code,
      customerId: customer?.id,
      customerName: customer ? customer.name : 'Consumidor final',
      items,
      subtotal,
      discount: safeDiscount,
      total,
      estimatedProfit: roundMoney(total - totalCost),
      paymentMethod,
      paid,
      status: 'concluida',
      sellerName,
      notes,
      soldAt,
      createdAt: soldAt,
      updatedAt: soldAt,
    }
  }

  const sales: Sale[] = [
    makeSale(1001, 56, 9, customers[2], 'pix', true, [
      { index: 8, qty: 4 },
      { index: 9, qty: 2 },
    ], 'Dono'),
    makeSale(1002, 49, 14, customers[0], 'dinheiro', true, [
      { index: 2, qty: 3 },
      { index: 0, qty: 1 },
    ], 'Atendente'),
    makeSale(1003, 41, 11, customers[1], 'credito', true, [
      { index: 1, qty: 1 },
      { index: 6, qty: 2 },
    ], 'Atendente'),
    makeSale(1004, 33, 16, customers[3], 'pix', true, [
      { index: 0, qty: 1 },
      { index: 4, qty: 1 },
      { index: 5, qty: 1 },
    ], 'Dono', 10, 'Desconto fidelidade'),
    makeSale(1005, 24, 10, customers[2], 'pix', true, [
      { index: 8, qty: 3 },
      { index: 2, qty: 2 },
    ], 'Dono'),
    makeSale(1006, 17, 15, customers[4], 'debito', true, [
      { index: 3, qty: 1 },
      { index: 7, qty: 1 },
      { index: 5, qty: 1 },
    ], 'Atendente'),
    makeSale(1007, 11, 9, customers[1], 'pix', true, [
      { index: 1, qty: 1 },
      { index: 6, qty: 1 },
    ], 'Atendente'),
    makeSale(1008, 6, 17, customers[0], 'fiado', false, [
      { index: 2, qty: 2 },
      { index: 0, qty: 1 },
    ], 'Dono', 0, 'Acertar no início do mês'),
    makeSale(1009, 2, 11, null, 'dinheiro', true, [
      { index: 4, qty: 1 },
      { index: 5, qty: 1 },
    ], 'Atendente'),
    makeSale(1010, 0, 10, customers[3], 'pix', true, [
      { index: 0, qty: 1 },
      { index: 3, qty: 1 },
    ], 'Dono'),
  ]

  const movements: StockMovement[] = products.map((product) => ({
    id: createId(),
    productId: product.id,
    productName: product.name,
    type: 'entrada',
    quantity: product.stock,
    previousStock: 0,
    newStock: product.stock,
    reason: 'Estoque inicial (dados de exemplo)',
    createdAt: product.createdAt,
  }))

  const dateDaysAgo = (daysAgo: number): string => isoDaysAgo(daysAgo).slice(0, 10)

  const expenses: Expense[] = [
    {
      id: createId(),
      description: 'Pedido mensal de rações cães e gatos',
      category: 'Fornecedores',
      supplier: 'Distribuidora Pet Sul',
      amount: 640,
      dueDate: dateDaysAgo(22),
      paid: true,
      createdAt: isoDaysAgo(22),
      updatedAt: now,
    },
    {
      id: createId(),
      description: 'Sal mineral e ração postura',
      category: 'Fornecedores',
      supplier: 'AgroNutri Campo',
      amount: 420,
      dueDate: dateDaysAgo(12),
      paid: true,
      createdAt: isoDaysAgo(12),
      updatedAt: now,
    },
    {
      id: createId(),
      description: 'Aluguel do ponto comercial',
      category: 'Aluguel',
      amount: 950,
      dueDate: dateDaysAgo(10),
      paid: true,
      createdAt: isoDaysAgo(10),
      updatedAt: now,
    },
    {
      id: createId(),
      description: 'Energia elétrica da loja',
      category: 'Energia',
      amount: 185.4,
      dueDate: dateDaysAgo(5),
      paid: true,
      createdAt: isoDaysAgo(5),
      updatedAt: now,
    },
    {
      id: createId(),
      description: 'Reposição de vermífugos e antipulgas',
      category: 'Fornecedores',
      supplier: 'VetBrasil Distribuição',
      amount: 290,
      dueDate: isoDaysAhead(5),
      paid: false,
      notes: 'Boleto bancário',
      createdAt: isoDaysAgo(2),
      updatedAt: now,
    },
  ]

  return {
    products,
    customers,
    sales,
    movements,
    expenses,
    settings: {
      ...createDefaultSettings(),
      storeCity: 'Matriz',
      updatedAt: now,
    },
  }
}
