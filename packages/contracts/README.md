# @q-ha-events/qha-contracts

Contrato das apps (`openapi.yaml`) e tipos TypeScript gerados a partir dele.
Trocar `@org` pelo nome da organização no GitHub.

    npm run build -w @q-ha-events/qha-contracts    # na raiz do qha-platform

- Alterar primeiro o `openapi.yaml`; `src/schema.ts` é gerado e não se edita à mão.
- Acrescentar campos opcionais não parte apps antigas; remover ou mudar nomes parte.
- `examples/events.service.ts` mostra o adaptador sobre o Supabase.

Ainda fora da versão 0.1: submissão de eventos, documentos, perfil e autenticação.
