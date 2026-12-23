FROM node:26.12.1-bookworm AS base
RUN apt-get update && apt-get install -y git curl zsh tree bash-completion vim \
    && npm install -g pnpm@12.14.0 \
    && sh -c "$(curl -fsSL https://raw.githubusercontent.com/ohmyzsh/ohmyzsh/master/tools/install.sh)" "" --unattended \
    && echo 'export SHELL=/usr/bin/zsh' >> /etc/profile \
    && echo 'export DEFAULT_USER=root' >> /etc/zsh/zshrc \
    && git config --system core.editor "vim"
WORKDIR /workspace

FROM base AS dev
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install
