-- Entrar com Google e Facebook (OAuth do Supabase Auth).
-- A conta criada pelo provedor não manda username nem display_name: chega com full_name/name, email e avatar_url.
-- O nick continua nascendo provisório ("u_" + parte do id, como já acontecia com nick inválido) e o app pede para a
-- pessoa escolher o nick no primeiro acesso (tela NickSetup, marca user_metadata.nick_chosen). Aqui só passamos a
-- aproveitar o nome que veio do provedor para o "nome que aparece na call", em vez de "Jogador novo".
-- Cadastro por email/senha não muda: ele sempre manda username e display_name.
begin;
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path='' as $$
declare uname text; display text;
begin
 uname:=trim(coalesce(new.raw_user_meta_data->>'username',''));
 if uname !~ '^[A-Za-z0-9_.!#$*+=~^?-]{3,24}$' then uname:='u_'||substr(replace(new.id::text,'-',''),1,20); end if;
 display:=trim(coalesce(new.raw_user_meta_data->>'display_name',new.raw_user_meta_data->>'full_name',new.raw_user_meta_data->>'name','Jogador novo'));
 if char_length(display) not between 2 and 60 then display:='Jogador novo'; end if;
 insert into public.profiles(id,username,display_name) values(new.id,uname,display);
 return new;
end; $$;
commit;
