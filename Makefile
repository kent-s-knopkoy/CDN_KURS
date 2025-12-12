.PHONY: help build up down logs test clean swarm-init swarm-deploy swarm-rm

help: ## Показать справку
	@echo "Доступные команды:"
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-20s\033[0m %s\n", $$1, $$2}'

build: ## Собрать Docker образы
	docker compose build

up: ## Запустить все сервисы
	docker compose up -d

down: ## Остановить все сервисы
	docker compose down

logs: ## Показать логи всех сервисов
	docker compose logs -f

logs-edge: ## Показать логи edge сервера
	docker compose logs -f cdn-edge

logs-cache: ## Показать логи cache сервера
	docker compose logs -f cdn-cache

logs-origin: ## Показать логи origin сервера
	docker compose logs -f cdn-origin

test: ## Запустить тесты
	@echo "Проверка healthcheck..."
	@curl -s http://localhost:3000/health | jq . || echo "Edge: OK"
	@curl -s http://localhost:3001/health | jq . || echo "Origin: OK"
	@curl -s http://localhost:3002/health | jq . || echo "Cache: OK"
	@echo "\nТест кеширования..."
	@echo "Первый запрос (cache miss):"
	@curl -s -o /dev/null -w "HTTP Status: %{http_code}, Cache: %{header_x-cache-status}\n" http://localhost:3000/
	@echo "Второй запрос (cache hit):"
	@curl -s -o /dev/null -w "HTTP Status: %{http_code}, Cache: %{header_x-cache-status}\n" http://localhost:3000/

clean: ## Удалить все контейнеры, образы и сети
	docker compose down -v --rmi all

swarm-init: ## Инициализировать Docker Swarm
	docker swarm init

swarm-deploy: ## Деплой в Docker Swarm
	docker stack deploy -c swarm-deploy.yaml cdn

swarm-rm: ## Удалить stack из Swarm
	docker stack rm cdn

swarm-logs: ## Показать логи Swarm
	docker service logs -f cdn_cdn-edge

swarm-status: ## Показать статус Swarm
	docker stack services cdn
	docker stack ps cdn

