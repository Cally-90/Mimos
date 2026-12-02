import type { Metadata } from 'next';
import { LegalPage } from '@/components/legal-page';

export const metadata: Metadata = { title: 'Política de Privacidade' };

export default function PrivacyPage() {
  return <LegalPage title="Política de Privacidade" updatedAt="2 de dezembro de 2026" sections={[
    { title: '1. Dados que recolhemos', body: 'Recolhemos dados de conta (nome, email e identificadores de autenticação), dados de perfil e loja, produtos, transações, livro-razão, pedidos de saque e registos técnicos necessários à segurança. Os dados de pagamento são recolhidos diretamente pela Stripe.' },
    { title: '2. Finalidades e bases legais', body: 'Tratamos dados para executar o contrato de prestação do serviço, cumprir obrigações legais e fiscais, prevenir fraude, garantir segurança e, quando aplicável, com base no consentimento. Emails transacionais de vendas e saques são necessários ao serviço; preferências podem ser ajustadas nas definições.' },
    { title: '3. Partilha com subprocessadores', body: 'Utilizamos Supabase para base de dados, autenticação e ficheiros; Stripe para pagamentos, Connect e transferências; Resend para email; e Vercel para alojamento. Estes fornecedores tratam apenas os dados necessários às respetivas funções e sob os seus termos de proteção de dados.' },
    { title: '4. Conservação', body: 'Os dados de conta são conservados enquanto a conta existir. Registos financeiros, de auditoria e fiscais podem ser mantidos pelo período legalmente exigido, mesmo após o encerramento, com acesso restrito. Logs de rate limiting são periódicos e de curta duração.' },
    { title: '5. Segurança', body: 'Aplicamos cookies httpOnly, RLS, encriptação em trânsito, validação de inputs, controlos de acesso, idempotência e livro-razão sem atualização ou eliminação pela aplicação. Nenhum sistema é infalível; incidentes relevantes serão tratados de acordo com a lei.' },
    { title: '6. Os seus direitos', body: 'Pode aceder e corrigir dados no dashboard, exportar vendas, terminar sessões e pedir a eliminação da conta quando não existirem saldos ou obrigações pendentes. Também pode opor-se a tratamentos ou pedir portabilidade, nos termos da legislação aplicável.' },
    { title: '7. Cookies', body: 'Usamos cookies estritamente necessários para autenticação e segurança da sessão. Não usamos cookies publicitários próprios. O tema claro/escuro pode ser guardado localmente no browser.' },
    { title: '8. Transferências internacionais', body: 'Os subprocessadores podem tratar dados fora do seu país. Nesses casos, são utilizadas as garantias contratuais e mecanismos de transferência previstos na legislação de proteção de dados aplicável.' },
    { title: '9. Contacto', body: 'Para exercer direitos ou colocar questões de privacidade, contacte privacidade@mimos.app. Pode ainda apresentar reclamação junto da autoridade de proteção de dados competente.' }
  ]} />;
}
