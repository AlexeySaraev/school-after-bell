import java.nio.file.Files
import java.nio.file.StandardCopyOption
import java.security.MessageDigest
import java.util.Locale

plugins { id("com.android.application") }

abstract class StageGameDocument : DefaultTask() {
    @get:InputFile @get:PathSensitive(PathSensitivity.NONE)
    abstract val html: RegularFileProperty

    @get:OutputDirectory
    abstract val assets: DirectoryProperty

    @TaskAction
    fun stage() {
        val source = html.get().asFile
        val output = assets.get().asFile.also { it.mkdirs() }.resolve("index.html")
        require(source.length() in 1..16L * 1024 * 1024) { "Ожидается самодостаточный HTML игры до 16 МБ." }
        Files.copy(source.toPath(), output.toPath(), StandardCopyOption.REPLACE_EXISTING)
        val digest = MessageDigest.getInstance("SHA-256").digest(output.readBytes())
            .joinToString("") { "%02x".format(Locale.ROOT, it.toInt() and 255) }
        logger.lifecycle("SchoolAfterBell game asset SHA-256: " + digest)
    }
}

android {
    namespace = "ru.schoolafterbell.game"
    compileSdk = 36

    defaultConfig {
        applicationId = "ru.schoolafterbell.game"
        minSdk = 26
        targetSdk = 36
        versionCode = 3
        versionName = "1.0.2"
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    buildTypes {
        release { isMinifyEnabled = false }
    }
    sourceSets.getByName("main").assets.setSrcDirs(emptyList<String>())
}

val checkedInGame = layout.projectDirectory.file("src/main/assets/index.html").asFile
val browserBuild = rootProject.file("../dist/index.html")
val sourceDocument = providers.gradleProperty("schoolWebFile").map(rootProject::file)
    .orElse(providers.provider { if (checkedInGame.isFile) checkedInGame else browserBuild })

androidComponents.onVariants { variant ->
    val capitalized = variant.name.replaceFirstChar { it.titlecase(Locale.ROOT) }
    val task = tasks.register<StageGameDocument>("stageSchoolGame" + capitalized) {
        html.set(layout.file(sourceDocument))
        assets.set(layout.buildDirectory.dir("generated/school-assets/" + variant.name))
    }
    variant.sources.assets?.addGeneratedSourceDirectory(task, StageGameDocument::assets)
}

