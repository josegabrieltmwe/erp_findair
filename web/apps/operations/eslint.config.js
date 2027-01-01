import vue from "eslint-plugin-vue";
import vueTsEslintConfig from "@vue/eslint-config-typescript";
import prettier from "@vue/eslint-config-prettier";
import { i18nGate } from "../../packages/platform/eslint/i18n-no-raw-text.js";

export default [
  ...vue.configs["flat/recommended"],
  ...vueTsEslintConfig(),
  prettier,
  // Gate i18n ('error').
  ...i18nGate("error"),
  {
    rules: {
      "vue/multi-word-component-names": "off",
      "@typescript-eslint/no-explicit-any": "warn",
      // Sintaxis de Vuetify para las tablas: <template #cell.id="{ item }"> (el punto no es un modificador de Vue).
      // El formulario de la oferta del carrier es UN objeto reactivo compartido con sus subcomponentes: mutar sus campos
      // (v-model="form.note") es el diseño; lo que sigue prohibido es reasignar la propia prop.
      "vue/no-mutating-props": ["error", { shallowOnly: true }],
      "vue/valid-v-slot": ["error", { allowModifiers: true }],
      // Desestructurar para descartar claves (`const { page, ...rest } = x`) o prefijarlas con «_» es un idioma válido.
      "@typescript-eslint/no-unused-vars": [
        "error",
        {
          ignoreRestSiblings: true,
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
        },
      ],
    },
  },
];
