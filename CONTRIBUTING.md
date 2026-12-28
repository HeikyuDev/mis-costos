# Cómo aportar

Mis Costos es un proyecto abierto. Puede sumar una función, corregir un error o proponer una idea.

## Si tiene una idea o encontró un error

Cuéntelo en [Issues](https://github.com/HeikyuDev/mis-costos/issues). Si es un error, indique qué hizo, qué esperaba, qué pasó y la versión de la aplicación (está al final de **Ajustes**). No adjunte su respaldo: contiene sus recetas.

## Si quiere programarlo

1. Haga un *fork* del repositorio y cree una rama.
2. Siga la [guía para desarrolladores](docs/desarrollo.md) para ejecutar la aplicación.
3. Haga el cambio, con una prueba si modifica cálculos o datos.
4. Compruebe que todo pase:

   ```bash
   npm run typecheck && npm run lint && npm test
   npm run build:web && npm run test:e2e
   ```

5. Abra un *pull request* que explique qué cambia y por qué. Si cambia una pantalla, agregue una captura.

Si el cambio es grande, abra antes un *issue* para conversarlo.

## Qué cuidar

- **Simple:** la aplicación responde cuánto cuesta una receta y a cuánto venderla. No registra ventas, compras ni stock.
- **Privada:** sin anuncios, cuentas, rastreo ni conexión a internet.
- **Clara:** textos en español neutro y sin tecnicismos. El código y los comentarios van en inglés.
- **Commits:** use [Conventional Commits](https://www.conventionalcommits.org/es/), por ejemplo `feat: add recipe tags`.

Al aportar, acepta que su código se publique bajo la licencia [MIT](LICENSE).
