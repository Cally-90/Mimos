import type { Metadata } from 'next';
import { LegalPage } from '@/components/legal-page';

export const metadata: Metadata = { title: 'Termos de Uso' };

export default function TermsPage() {
  return <LegalPage title="Termos de Uso" updatedAt="2 de dezembro de 2026" sections={[
    { title: '1. Objeto e aceitação', body: 'A Mimos disponibiliza ferramentas para criação de produtos, geração de links de pagamento e gestão de vendas através da Stripe. Ao criar uma conta, o utilizador aceita estes termos e a Política de Privacidade. Se não concordar, não deve utilizar o serviço.' },
    { title: '2. Conta e elegibilidade', body: 'O utilizador deve fornecer informação verdadeira, manter a confidencialidade das credenciais e confirmar o seu email. É responsável por todas as operações realizadas na conta. Contas podem ser suspensas em caso de fraude, abuso, violação legal ou risco para outros utilizadores.' },
    { title: '3. Produtos e pagamentos', body: 'O vendedor é responsável pela legalidade, descrição, preço, entrega e suporte dos produtos. Os pagamentos são processados pela Stripe e estão sujeitos aos termos da Stripe e aos requisitos de KYC/AML. A Mimos não armazena dados completos de cartões.' },
    { title: '4. Comissão, saldo e retenção', body: 'A comissão apresentada no momento da venda é deduzida ao valor bruto. O crédito líquido fica sujeito ao período de retenção configurado para cobertura de disputas e reembolsos. O saldo disponível resulta exclusivamente do livro-razão mantido no servidor.' },
    { title: '5. Saques', body: 'Os saques exigem uma conta Stripe Connect com levantamentos ativos e estão sujeitos a limites, revisão e controlos de segurança. Pedidos rejeitados ou cancelados têm o respetivo valor devolvido ao saldo. Transferências concluídas não podem ser revertidas pela Mimos sem processo de suporte.' },
    { title: '6. Reembolsos e litígios', body: 'Reembolsos registados na Stripe geram um débito proporcional no livro-razão. O vendedor deve cooperar na resolução de disputas e manter saldo suficiente quando aplicável. Chargebacks podem originar ajustes posteriores.' },
    { title: '7. Utilização proibida', body: 'É proibido vender bens ou serviços ilícitos, violar direitos de terceiros, contornar controlos de segurança, manipular saldos, usar o serviço para branqueamento de capitais ou interferir com a disponibilidade da plataforma.' },
    { title: '8. Disponibilidade e responsabilidade', body: 'O serviço é fornecido com medidas razoáveis de segurança e continuidade, mas depende de terceiros como Stripe, Supabase e Vercel. Na medida permitida pela lei, a Mimos não responde por lucros cessantes ou danos indiretos. Nada nestes termos exclui responsabilidade que não possa ser legalmente excluída.' },
    { title: '9. Alterações e cessação', body: 'Podemos atualizar funcionalidades e estes termos, comunicando alterações materiais pelos canais disponíveis. O utilizador pode apagar a conta quando não tiver saldo nem saques pendentes. Podemos encerrar contas que violem estes termos, preservando os registos legalmente exigidos.' },
    { title: '10. Contacto e lei aplicável', body: 'Questões sobre o serviço podem ser enviadas para suporte@mimos.app. A lei aplicável e o foro competente são os previstos na legislação imperativa de proteção do consumidor do país de residência do utilizador.' }
  ]} />;
}
