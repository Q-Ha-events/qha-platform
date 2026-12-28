# Supabase do Q'Há

Base de dados provisória partilhada pela app do visitante e pelo portal do organizador.
Esquema e regras de acesso só mudam por migração.

## Preparar (na raiz do qha-platform, com o Docker a correr)

    npm install --save-dev supabase
    npx supabase init          # cria supabase/config.toml
    npx supabase start         # base de dados local
    npx supabase db reset      # aplica migrações e seed.sql

## Aplicar no projeto de desenvolvimento

    npx supabase login
    npx supabase link --project-ref <ref do projeto>
    npx supabase db push --dry-run
    npx supabase db push                  # acrescentar --include-seed para os dados fictícios

## Criar um organizador

Criar o utilizador em Authentication e correr no SQL Editor:

    insert into public.organizers (id, name)
    values ('<uuid do utilizador>', 'Nome da entidade');

## Publicar um evento submetido

    update public.events set status = 'published' where id = '<uuid>';

## Acesso

| Quem | Pode |
|---|---|
| Visitante, com ou sem conta | Ler eventos publicados e não escondidos |
| Utilizador com conta | Ler e alterar o seu perfil |
| Organizador | Gerir os seus eventos e documentos; só grava `draft` ou `submitted` |
| Equipa / qha-ingest | Publicar e importar |

## Cuidados

- O repositório é público: nada de chaves, palavras-passe ou dados pessoais.
- A chave secreta nunca vai nas apps.
