cmake_minimum_required(VERSION 3.20)
project(latexic VERSION 0.1.0 LANGUAGES CXX)

find_package(CURL REQUIRED)
find_package(nlohmann_json 3.10 QUIET)
if(NOT nlohmann_json_FOUND)
  include(FetchContent)
  FetchContent_Declare(json URL https://github.com/nlohmann/json/releases/download/v3.11.3/json.tar.xz
    URL_HASH SHA256=d6c65aca6b1ed68e7a182f4757257b107ae403032760ed6ef121c9d55e81757d)
  FetchContent_MakeAvailable(json)
endif()

add_library(latexic src/latexic.cpp)
add_library(latexic::latexic ALIAS latexic)
target_compile_features(latexic PUBLIC cxx_std_20)
target_include_directories(latexic PUBLIC include)
target_link_libraries(latexic PUBLIC nlohmann_json::nlohmann_json PRIVATE CURL::libcurl)
# Where the engine is on this computer. An installed program names its own copy in StartOptions::engine_file or LATEXIC_ENGINE.
target_compile_definitions(latexic PRIVATE LATEXIC_ENGINE_FILE="${CMAKE_CURRENT_SOURCE_DIR}/engine.mjs")
